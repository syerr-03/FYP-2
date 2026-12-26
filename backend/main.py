
from pathlib import Path
import os
import math

import firebase_admin
from firebase_admin import auth, firestore
import joblib
import numpy as np
import onnxruntime as ort
import pandas as pd

from fastapi import FastAPI, Header, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware

BASE_DIR = Path(__file__).resolve().parent
MODEL_DIR = BASE_DIR / "saved_models"
DATA_DIR = BASE_DIR / "data"

app = FastAPI(title="OrderAI Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# FIREBASE
if not firebase_admin._apps:
    firebase_admin.initialize_app()

firebase_db = firestore.client()

# ONNX LSTM
onnx_session = ort.InferenceSession(
    str(MODEL_DIR / "lstm_demand.onnx"),
    providers=["CPUExecutionProvider"]
)

onnx_input_name = onnx_session.get_inputs()[0].name
onnx_output_name = onnx_session.get_outputs()[0].name

scaler_X = joblib.load(MODEL_DIR / "scaler_X_final.pkl")
scaler_y = joblib.load(MODEL_DIR / "scaler_y_final.pkl")
sequence_length = 12

# ISOLATION FOREST V2
anomaly_model_v2 = joblib.load(
    MODEL_DIR / "Isolation_Forest_Anomaly_V2.pkl"
)
anomaly_scaler_v2 = joblib.load(
    MODEL_DIR / "Anomaly_Scaler_V2.pkl"
)
anomaly_features_v2 = joblib.load(
    MODEL_DIR / "Anomaly_Features_V2.pkl"
)

PRODUCT_CODE_MAPPING = {
    "AKMK_COMBO": "AMK_COMBO",
    "A-LOVE CLEANSING GEL (200ML)": "A-LOVE 200ML",
    "AESTAR MOISTURISING DAY CREAM 30ML": "AESTAR30"
}

# AUTHENTICATION
def require_roles(*allowed_roles):
    async def verify(
        authorization: str | None = Header(default=None)
    ):
        if not authorization or not authorization.startswith("Bearer "):
            raise HTTPException(401, "Unauthorized")

        try:
            token = authorization.split(" ", 1)[1]
            decoded = auth.verify_id_token(token)
        except Exception:
            raise HTTPException(401, "Invalid token")

        user_doc = firebase_db.collection("users").document(
            decoded["uid"]
        ).get()

        user = user_doc.to_dict() if user_doc.exists else {}

        if user.get("Status") != "Active":
            raise HTTPException(403, "Access denied")

        role = str(user.get("Role", "")).strip().lower()

        if role not in allowed_roles:
            raise HTTPException(403, "Access denied")

        return decoded

    return verify

admin = Depends(require_roles("admin"))
inventory_user = Depends(require_roles("admin", "operator"))

# LOAD HISTORICAL DATA
df = pd.read_excel(
    DATA_DIR / "FYP_Master_All_43_Products_Related.xlsx",
    sheet_name="Demand_Model_Input"
)

df["Date"] = pd.to_datetime(dict(
    year=pd.to_numeric(df["Year"]),
    month=pd.to_numeric(df["Month_Number"]),
    day=1
))

df["Net_Sold_Quantity"] = pd.to_numeric(
    df["Net_Sold_Quantity"], errors="coerce"
).fillna(0)

df = df.sort_values(["Product_Code", "Date"])


def get_firebase_monthly_sales():
    from collections import defaultdict

    monthly_sales = defaultdict(float)

    for order in firebase_db.collection("orders").stream():
        data = order.to_dict() or {}

        if data.get("Delivery_Status") != "Delivered":
            continue

        order_date = str(data.get("Order_Date", ""))[:7]

        if not order_date:
            continue

        for item in data.get("items", []):
            code = str(item.get("Product_Code", "")).strip()
            code = PRODUCT_CODE_MAPPING.get(code, code)
            quantity = float(item.get("Quantity", 0) or 0)
            monthly_sales[(code, order_date)] += quantity

    return monthly_sales


def get_updated_demand_data():
    updated_df = df.copy()
    monthly_sales = get_firebase_monthly_sales()

    last_month = updated_df["Date"].max()
    current_month = pd.Timestamp.today().replace(day=1).normalize()

    new_rows = []

    for month in pd.date_range(
        start=last_month + pd.DateOffset(months=1),
        end=current_month - pd.DateOffset(months=1),
        freq="MS"
    ):
        month_key = month.strftime("%Y-%m")

        for code, group in df.groupby("Product_Code"):
            new_rows.append({
                "Product_Code": code,
                "Product_Name": group["Product_Name"].iloc[-1],
                "Date": month,
                "Net_Sold_Quantity": monthly_sales.get(
                    (str(code), month_key), 0
                )
            })

    if new_rows:
        updated_df = pd.concat(
            [updated_df, pd.DataFrame(new_rows)],
            ignore_index=True
        )

    return updated_df.sort_values(["Product_Code", "Date"])


def build_forecast(months):
    if months not in [1, 3, 6, 12]:
        raise HTTPException(
            400, "Months must be 1, 3, 6 or 12"
        )

    today = pd.Timestamp.today()
    current_month = pd.Timestamp(
        year=today.year, month=today.month, day=1
    )

    forecast_start = current_month + pd.DateOffset(months=1)
    forecast_end = forecast_start + pd.DateOffset(months=months - 1)

    results = []
    updated_df = get_updated_demand_data()

    for code, group in updated_df.groupby("Product_Code"):
        group = group.sort_values("Date")
        product_name = group["Product_Name"].iloc[-1]
        history = group["Net_Sold_Quantity"].astype(float).tolist()

        if len(history) < 12:
            continue

        next_date = group["Date"].max() + pd.DateOffset(months=1)

        while next_date <= forecast_end:
            X = np.array(history[-12:][::-1]).reshape(1, 12)
            X = scaler_X.transform(X).reshape(1, 12, 1)
            X = X.astype(np.float32)

            prediction_scaled = onnx_session.run(
                [onnx_output_name],
                {onnx_input_name: X}
            )[0]

            prediction = scaler_y.inverse_transform(
                prediction_scaled
            )[0][0]

            prediction = max(0, float(prediction))
            history.append(prediction)

            if forecast_start <= next_date <= forecast_end:
                results.append({
                    "Date": next_date.strftime("%Y-%m-%d"),
                    "Month": next_date.strftime("%b"),
                    "Product_Code": str(code),
                    "Product_Name": str(product_name),
                    "Predicted_Quantity": round(prediction, 2)
                })

            next_date += pd.DateOffset(months=1)

    return {
        "forecast_months": months,
        "forecast_start": forecast_start.strftime("%Y-%m-%d"),
        "forecast_end": forecast_end.strftime("%Y-%m-%d"),
        "data": results
    }


@app.get("/")
def home():
    return "OrderAI FastAPI Backend is running"


@app.get("/predict-demand", dependencies=[admin])
def predict_demand(months: int = 6):
    try:
        return build_forecast(months)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, str(e))


@app.get("/inventory", dependencies=[inventory_user])
def get_inventory():
    try:
        stock_df = pd.read_excel(
            DATA_DIR / "FYP_Master_All_43_Products_Related.xlsx",
            sheet_name="Stock_Model_Input"
        )

        stock_df["Year"] = pd.to_numeric(
            stock_df["Year"], errors="coerce"
        )
        stock_df["Month_Number"] = pd.to_numeric(
            stock_df["Month_Number"], errors="coerce"
        )

        stock_df = stock_df.sort_values(
            ["Product_Code", "Year", "Month_Number"]
        )

        latest = stock_df.groupby(
            "Product_Code", as_index=False
        ).tail(1)

        result = []

        for _, row in latest.iterrows():
            stock = int(row.get("Ending_Stock", 0) or 0)

            result.append({
                "Product_Code": str(row.get("Product_Code", "")),
                "Product_Name": str(row.get("Product_Name", "")),
                "Current_Stock": stock,
                "Reserved_Stock": 0,
                "Available_Stock": stock,
                "Reorder_Level": int(row.get("Reorder_Level", 0) or 0),
                "Safety_Stock": int(row.get("Safety_Stock", 0) or 0),
                "Lead_Time_Days": int(row.get("Lead_Time_Days", 0) or 0),
                "Stock_Year": int(row.get("Year", 0) or 0),
                "Stock_Month": int(row.get("Month_Number", 0) or 0)
            })

        return result

    except Exception as e:
        raise HTTPException(500, str(e))


@app.get("/customer-segmentation", dependencies=[admin])
def customer_segmentation():
    try:
        orders = []

        for doc in firebase_db.collection("orders").stream():
            data = doc.to_dict() or {}

            name = str(data.get("Customer_Name") or "").strip()
            phone = str(data.get("Phone_Number") or "").strip()

            if not name:
                continue

            order_date = pd.to_datetime(
                data.get("Order_Date"), errors="coerce"
            )

            quantity = sum(
                float(item.get("Quantity", 0) or 0)
                for item in (data.get("items") or [])
            )

            orders.append({
                "Order_ID": str(data.get("Order_ID") or doc.id),
                "Firestore_ID": doc.id,
                "Customer_Key": name.lower() + "|" + phone,
                "Customer_Name": name,
                "Customer_ID": phone if phone else name.lower(),
                "Order_Date": order_date,
                "Quantity": quantity,
                "Delivery_Status": str(data.get("Delivery_Status") or "").strip(),
                "Order_Status": str(data.get("Order_Status") or "").strip()
            })

        if not orders:
            return {
                "total_customers": 0,
                "segment_counts": {},
                "data": []
            }

        customer_df = pd.DataFrame(orders)
        issue_types = {}

        for doc in firebase_db.collection("delivery_issues").stream():
            issue = doc.to_dict() or {}
            order_id = str(issue.get("Order_ID") or "").strip()
            issue_type = str(issue.get("Delivery_Issue_Type") or "").strip()

            if order_id and issue_type:
                issue_types.setdefault(order_id, set()).add(issue_type)

        problem_statuses = {
            "canceled", "cancelled", "returned",
            "not received", "delayed", "delivery delayed"
        }

        def has_issue(row):
            statuses = {
                str(row["Delivery_Status"]).lower().strip(),
                str(row["Order_Status"]).lower().strip()
            }

            statuses.update(
                x.lower().strip()
                for x in issue_types.get(row["Order_ID"], set())
            )

            return bool(statuses & problem_statuses)

        customer_df["Has_Issue"] = customer_df.apply(has_issue, axis=1)
        customer_df["Has_Anomaly"] = False

        valid = customer_df[
            customer_df["Order_Date"].notna()
            & (customer_df["Quantity"] > 0)
        ].copy()

        if not valid.empty:
            valid = valid.sort_values(
                ["Order_Date", "Order_ID"]
            ).reset_index(drop=True)

            valid["Order_Frequency_7D"] = 0

            for customer_id, group in valid.groupby("Customer_ID"):
                dates = group["Order_Date"]

                for idx, date in dates.items():
                    count = (
                        (dates < date)
                        & (dates >= date - pd.Timedelta(days=7))
                    ).sum()

                    valid.loc[idx, "Order_Frequency_7D"] = int(count)

            X = anomaly_scaler_v2.transform(
                valid[anomaly_features_v2]
            )

            valid["Has_Anomaly"] = (
                anomaly_model_v2.predict(X) == -1
            )

            anomaly_ids = set(
                valid.loc[valid["Has_Anomaly"], "Firestore_ID"]
            )

            customer_df["Has_Anomaly"] = customer_df[
                "Firestore_ID"
            ].isin(anomaly_ids)

        summary = customer_df.groupby("Customer_Key").agg(
            Customer_Name=("Customer_Name", "first"),
            Total_Orders=("Order_ID", "nunique"),
            Anomaly_Orders=("Has_Anomaly", "sum"),
            Issue_Orders=("Has_Issue", "sum")
        ).reset_index()

        summary["Order_Anomalies"] = summary["Anomaly_Orders"] > 0
        summary["Order_Delivery_Issues"] = summary["Issue_Orders"] >= 2

        summary["Segment"] = summary.apply(
            lambda row: (
                "Customers Requiring Attention"
                if row["Order_Anomalies"] or row["Order_Delivery_Issues"]
                else "Normal Customers"
            ),
            axis=1
        )

        summary = summary.sort_values("Customer_Name").reset_index(drop=True)

        return {
            "total_customers": len(summary),
            "segment_counts": summary["Segment"].value_counts().to_dict(),
            "data": summary.to_dict(orient="records")
        }

    except Exception as e:
        raise HTTPException(500, str(e))


@app.get("/anomaly-detection", dependencies=[admin])
def anomaly_detection():
    try:
        model = joblib.load(MODEL_DIR / "Isolation_Forest_Anomaly_Model.pkl")
        scaler = joblib.load(MODEL_DIR / "Anomaly_Scaler.pkl")
        features = joblib.load(MODEL_DIR / "Anomaly_Features.pkl")

        data = pd.read_excel(
            DATA_DIR / "FYP_Master_All_43_Products_Related.xlsx",
            sheet_name="Master_Order_History"
        )

        X = scaler.transform(data[features].copy())
        predictions = model.predict(X)
        scores = model.decision_function(X)

        data["Anomaly_Prediction"] = predictions
        data["Anomaly_Score"] = scores

        anomalies = data[data["Anomaly_Prediction"] == -1].copy()
        anomalies = anomalies.sort_values("Anomaly_Score")

        if "Order_Date" in anomalies.columns:
            anomalies["Order_Date"] = pd.to_datetime(
                anomalies["Order_Date"], errors="coerce"
            ).dt.strftime("%Y-%m-%d")

        records = anomalies.astype(object).where(
            pd.notnull(anomalies), None
        ).to_dict(orient="records")

        return {
            "total_transactions": len(data),
            "anomalies_detected": len(anomalies),
            "normal_transactions": int((predictions == 1).sum()),
            "data": records
        }

    except Exception as e:
        raise HTTPException(500, str(e))


@app.get("/anomaly-detection-v2", dependencies=[admin])
def anomaly_detection_v2():
    try:
        orders = []

        for doc in firebase_db.collection("orders").stream():
            data = doc.to_dict() or {}
            phone = str(data.get("Phone_Number") or "").strip()
            name = str(data.get("Customer_Name") or "").strip()

            order_date = pd.to_datetime(
                data.get("Order_Date"), errors="coerce"
            )

            if pd.isna(order_date):
                continue

            quantity = sum(
                float(item.get("Quantity", 0) or 0)
                for item in (data.get("items") or [])
            )

            if quantity <= 0:
                continue

            orders.append({
                "Order_ID": doc.id,
                "Customer_Name": name,
                "Customer_ID": phone if phone else name.lower(),
                "Order_Date": order_date,
                "Quantity": quantity,
                "Order_Status": data.get("Order_Status", "")
            })

        if not orders:
            return {
                "total_orders": 0,
                "anomalies_detected": 0,
                "normal_orders": 0,
                "data": []
            }

        data = pd.DataFrame(orders).sort_values(
            ["Order_Date", "Order_ID"]
        ).reset_index(drop=True)

        data["Order_Frequency_7D"] = 0

        for customer_id, group in data.groupby("Customer_ID"):
            dates = group["Order_Date"]

            for idx, date in dates.items():
                count = (
                    (dates < date)
                    & (dates >= date - pd.Timedelta(days=7))
                ).sum()

                data.loc[idx, "Order_Frequency_7D"] = int(count)

        X = anomaly_scaler_v2.transform(data[anomaly_features_v2])

        data["Anomaly_Prediction"] = anomaly_model_v2.predict(X)
        data["Anomaly_Score"] = anomaly_model_v2.decision_function(X)

        data["Anomaly_Status"] = data["Anomaly_Prediction"].map({
            1: "Normal",
            -1: "Anomaly"
        })

        def reason(row):
            reasons = []

            if row["Quantity"] >= 9:
                reasons.append("Unusually high order quantity")

            if row["Order_Frequency_7D"] >= 2:
                reasons.append("Frequent orders within 7 days")

            if not reasons:
                reasons.append("Unusual order pattern")

            return ", ".join(reasons)

        data["Anomaly_Reason"] = data.apply(reason, axis=1)

        anomalies = data[data["Anomaly_Prediction"] == -1].copy()
        anomalies = anomalies.sort_values("Anomaly_Score")
        anomalies["Order_Date"] = anomalies["Order_Date"].dt.strftime("%Y-%m-%d")

        return {
            "total_orders": len(data),
            "anomalies_detected": len(anomalies),
            "normal_orders": int((data["Anomaly_Prediction"] == 1).sum()),
            "data": anomalies.to_dict(orient="records")
        }

    except Exception as e:
        raise HTTPException(500, str(e))


@app.get("/operational-risk", dependencies=[admin])
def operational_risk():
    try:
        forecasts = build_forecast(1)["data"]

        inventory_docs = firebase_db.collection("inventory").stream()
        inventory_map = {}

        for doc in inventory_docs:
            item = doc.to_dict() or {}
            code = str(item.get("Product_Code", "")).strip().upper()

            if code:
                inventory_map[code] = item

        results = []

        for forecast in forecasts:
            code = str(forecast["Product_Code"]).strip().upper()
            inventory = inventory_map.get(code)

            if inventory is None:
                results.append({
                    "Product_Code": code,
                    "Product_Name": forecast["Product_Name"],
                    "Risk_Level": "Unknown",
                    "Reason": "Inventory data not found"
                })
                continue

            demand = max(0, math.ceil(float(forecast["Predicted_Quantity"])))
            stock = max(0, int(inventory.get("Available_Stock", 0)))
            safety = max(0, int(inventory.get("Safety_Stock", 0)))
            shortage = max(0, demand - stock)

            if demand > stock:
                risk = "High"
                recommendation = "Replenish stock before expected demand."
            elif demand > max(0, stock - safety):
                risk = "Medium"
                recommendation = "Monitor stock and prepare replenishment."
            else:
                risk = "Low"
                recommendation = "Stock is sufficient based on forecast."

            results.append({
                "Product_Code": code,
                "Product_Name": forecast["Product_Name"],
                "Predicted_Demand": demand,
                "Available_Stock": stock,
                "Safety_Stock": safety,
                "Potential_Shortage": shortage,
                "Risk_Level": risk,
                "Recommendation": recommendation
            })

        order = {"High": 0, "Medium": 1, "Low": 2, "Unknown": 3}
        results.sort(key=lambda x: order.get(x["Risk_Level"], 3))

        return {
            "forecast_months": 1,
            "total_products": len(results),
            "high_risk": sum(x["Risk_Level"] == "High" for x in results),
            "medium_risk": sum(x["Risk_Level"] == "Medium" for x in results),
            "low_risk": sum(x["Risk_Level"] == "Low" for x in results),
            "data": results
        }

    except Exception as e:
        raise HTTPException(500, str(e))


@app.get("/cancellation-data-check", dependencies=[admin])
def cancellation_data_check():
    try:
        counts = {
            "Canceled": 0,
            "Delivered": 0,
            "Other": 0
        }

        for doc in firebase_db.collection("orders").stream():
            order = doc.to_dict() or {}
            status = str(order.get("Delivery_Status") or "").strip().lower()

            if status in ["canceled", "cancelled"]:
                counts["Canceled"] += 1
            elif status == "delivered":
                counts["Delivered"] += 1
            else:
                counts["Other"] += 1

        total = sum(counts.values())

        return {
            "total_orders": total,
            "status_counts": counts,
            "cancellation_rate": round(
                counts["Canceled"] / total * 100, 2
            ) if total else 0
        }

    except Exception as e:
        raise HTTPException(500, str(e))


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=int(os.environ.get("PORT", 5000)),
        reload=False
    )
