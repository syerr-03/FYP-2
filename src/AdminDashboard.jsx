import { useEffect, useState } from "react";
import { db } from "./firebase";
import {
  collection,
  onSnapshot,
  doc,
  setDoc,
  runTransaction,
  serverTimestamp,
} from "firebase/firestore";
import {
  BarChart, Bar, ScatterChart, Scatter, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine, PieChart, Pie, Cell, Legend,
  } from "recharts";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { recordStockHistory } from "./stockHistory";
import "./AdminDashboard.css";

function AdminDashboard({ onLogout }) {
  const [activePage, setActivePage] = useState("dashboard");
  const [showReportMenu, setShowReportMenu] = useState(false);

useEffect(() => {
  setShowReportMenu(false);
}, [activePage]);
  const [showRiskDetails, setShowRiskDetails] = useState(false);
const [riskSearch, setRiskSearch] = useState("");
const [riskTypeFilter, setRiskTypeFilter] = useState("All");
const [riskLevelFilter, setRiskLevelFilter] = useState("All");

const riskRowsPerPage = 5;

useEffect(() => {
  if (showRiskDetails && activePage === "risk") {
    document.getElementById("risk-details-table")
      ?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
  }
}, [showRiskDetails, activePage]);

useEffect(() => {
  setRiskPage(1);
}, [riskSearch, riskTypeFilter, riskLevelFilter]);
  const [fromDashboard, setFromDashboard] = useState(false);

  const openFromDashboard = (page) => {
    setFromDashboard(true);
    setActivePage(page);
  };

  const backToDashboard = () => {
    setFromDashboard(false);
    setActivePage("dashboard");
  };
  const [activeDashboardCard, setActiveDashboardCard] = useState("total");

  const [pendingPage, setPendingPage] = useState(1);
  const [stockPage, setStockPage] = useState(1);
  const [riskPage, setRiskPage] = useState(1);
  const [orderPage, setOrderPage] = useState(1);

  const [activeInventoryCard, setActiveInventoryCard] = useState("prediction");
  const [inventoryPage, setInventoryPage] = useState(1);
  const inventoryRowsPerPage = 5;

  const dashboardRowsPerPage = 5;
  const orderRowsPerPage = 5;
  const [dashboardChartPeriod, setDashboardChartPeriod] = useState("Daily");
  const [showRecentOrders, setShowRecentOrders] = useState(false);

  // ORDER MANAGEMENT SEARCH & FILTER
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("All");
  const [orderDateFilter, setOrderDateFilter] = useState("All");

  const [customStartDate, setCustomStartDate] = useState("");
  const [customEndDate, setCustomEndDate] = useState("");
  const [showCustomDatePopup, setShowCustomDatePopup] = useState(true);
  useEffect(() => {
  setOrderPage(1);
    }, [
      orderSearch,
      orderStatusFilter,
      orderDateFilter,
      customStartDate,
      customEndDate
    ]);
  const [orders, setOrders] = useState([]);
  const [inventoryData, setInventoryData] = useState([]);
  const [viewProductId, setViewProductId] = useState(null);
  const [editStock, setEditStock] = useState(false);
  const [stockInput, setStockInput] = useState("");
  const [stockSaving, setStockSaving] = useState(false);
  const [showAddProduct, setShowAddProduct] = useState(false);

const [newProduct, setNewProduct] = useState({
  Product_Code: "",
  Product_Name: "",
  Current_Stock: "",
  Reorder_Level: "",
  Safety_Stock: "",
});

const [productSaving, setProductSaving] = useState(false);
  
  const viewedProduct = inventoryData.find(
    (p) => p.id === viewProductId
  );


const addProduct = async () => {
  if (productSaving) return;

  const code = newProduct.Product_Code.trim().toUpperCase();
  const name = newProduct.Product_Name.trim();
  const current = Number(newProduct.Current_Stock);
  const reorder = Number(newProduct.Reorder_Level);
  const safety = Number(newProduct.Safety_Stock);

  if (
    !code ||
    !name ||
    !/^[A-Z0-9_-]+$/.test(code) ||
    [
      newProduct.Current_Stock,
      newProduct.Reorder_Level,
      newProduct.Safety_Stock,
    ].some((value) => String(value).trim() === "") ||
    [current, reorder, safety].some(
      (value) => !Number.isSafeInteger(value) || value < 0
    )
  ) {
    alert("Please enter valid product details.");
    return;
  }

  if (safety > reorder) {
    alert("Safety stock cannot exceed minimum stock.");
    return;
  }

  if (
    inventoryData.some(
      (item) =>
        String(item.Product_Code || "").trim().toUpperCase() === code
    )
  ) {
    alert("Product ID already exists.");
    return;
  }

  setProductSaving(true);

  try {
    const productRef = doc(db, "inventory", code);

    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(productRef);

      if (snapshot.exists()) {
        throw new Error("Product ID already exists.");
      }

      transaction.set(productRef, {
        Product_Code: code,
        Product_Name: name,
        Current_Stock: current,
        Reserved_Stock: 0,
        Available_Stock: current,
        Reorder_Level: reorder,
        Safety_Stock: safety,
        Lead_Time_Days: null,
        Is_Deleted: false,
        Last_Updated: serverTimestamp(),
      });

      // RECORD INITIAL STOCK HISTORY
      recordStockHistory(
        transaction,
        {
          Product_Code: code,
          Product_Name: name,
        },
        0,
        current,
        "Initial Stock",
        "admin001"
      );
    });

    setShowAddProduct(false);

    setNewProduct({
      Product_Code: "",
      Product_Name: "",
      Current_Stock: "",
      Reorder_Level: "",
      Safety_Stock: "",
    });

    setInventorySearch(code);
    setInventoryStatusFilter("All");
    setActiveInventoryCard("total");
    setInventoryPage(1);

    alert("Product added successfully.");

  } catch (error) {
    alert(error.message);
  } finally {
    setProductSaving(false);
  }
};


  const deleteProduct = async () => {
  if (!viewedProduct || stockSaving) return;

  const productCode = String(
    viewedProduct.Product_Code || ""
  ).trim().toUpperCase();

  const hasActiveOrder = orders.some((order) => {
    const completed = ["Delivered", "Canceled", "Cancelled", "Returned"];

    if (
      completed.includes(order.Delivery_Status) ||
      completed.includes(order.Order_Status)
    ) {
      return false;
    }

    const items = order.items?.length
      ? order.items
      : [order];

    return items.some((item) =>
      String(item.Product_Code || "")
        .trim().toUpperCase() === productCode
    );
  });

  if (hasActiveOrder) {
    alert("Cannot delete product with active orders.");
    return;
  }

  if (!window.confirm(
    `Delete ${viewedProduct.Product_Name}?`
  )) return;

  setStockSaving(true);

  try {
    const productRef = doc(db, "inventory", viewedProduct.id);

    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(productRef);

      if (!snapshot.exists()) {
        throw new Error("Product not found.");
      }

      if (Number(snapshot.data().Reserved_Stock || 0) > 0) {
        throw new Error("Cannot delete product with reserved stock.");
      }

      transaction.update(productRef, {
        Is_Deleted: true,
        Last_Updated: serverTimestamp(),
      });
    });

    setEditStock(false);
    setViewProductId(null);

    alert("Product deleted successfully.");

  } catch (error) {
    alert(error.message);
  } finally {
    setStockSaving(false);
  }
};

 
  const saveStock = async () => {
    const newStock = Number(stockInput);

    if (
      stockInput.trim() === "" ||
      !Number.isSafeInteger(newStock) ||
      newStock < 0
    ) {
      alert("Please enter a valid stock quantity.");
      return;
    }

    setStockSaving(true);

    try {
      const productRef = doc(db, "inventory", viewProductId);

      await runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(productRef);

        if (!snapshot.exists() || snapshot.data().Is_Deleted) {
          throw new Error("Product not found.");
        }

        const product = snapshot.data();
        const previousStock = Number(product.Current_Stock || 0);
        const reserved = Number(product.Reserved_Stock || 0);

        if (newStock < reserved) {
          throw new Error(
            "Current stock cannot be less than reserved stock."
          );
        }

        transaction.update(productRef, {
          Current_Stock: newStock,
          Available_Stock: newStock - reserved,
          Last_Updated: serverTimestamp(),
        });

        // RECORD STOCK HISTORY
        if (newStock !== previousStock) {
          recordStockHistory(
            transaction,
            product,
            previousStock,
            newStock,
            "Stock Adjustment",
            "admin001"
          );
        }
      });

      setEditStock(false);
    } catch (error) {
      alert(error.message);
    } finally {
      setStockSaving(false);
    }
  };

  
  const [showAllStockPredictions, setShowAllStockPredictions] = useState(false);
  useEffect(() => {
    if (showAllStockPredictions) {
      document.getElementById("stock-replenishment-list")?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    }
  }, [showAllStockPredictions]);
  const [inventorySearch, setInventorySearch] = useState("");
  const [inventoryStatusFilter, setInventoryStatusFilter] = useState("All");
  const [customerSegmentation, setCustomerSegmentation] = useState([]);
  const [customerSegmentCounts, setCustomerSegmentCounts] = useState({});
  const customerNormalCount =
  customerSegmentCounts["Normal Customers"] || 0;

const customerAttentionCount =
  customerSegmentCounts["Customers Requiring Attention"] || 0;

const customerChartData = [
  {
    name: "Normal Customers",
    value: customerNormalCount,
    color: "#75465D",
  },
  {
    name: "Requires Attention",
    value: customerAttentionCount,
    color: "#CDA8B9",
  },
];

const customerBehaviourData = [
  {
    name: "Normal Customers",
    value: customerNormalCount,
    color: "#75465D",
  },
  {
    name: "Unusual Order Patterns",
    value: customerSegmentation.filter(
      customer => customer.Order_Anomalies === true
    ).length,
    color: "#DDA84B",
  },
  {
    name: "Repeated Order Issues",
    value: customerSegmentation.filter(
      customer => customer.Order_Delivery_Issues === true
    ).length,
    color: "#C94B65",
  },
];
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerPage, setCustomerPage] = useState(1);
  const [showCustomerDetails, setShowCustomerDetails] = useState(false);

useEffect(() => {
  if (showCustomerDetails) {
    document.getElementById("customer-details-table")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}, [showCustomerDetails]);
  const customerRowsPerPage = 5;
  const [customerSegmentFilter, setCustomerSegmentFilter] = useState("All");
  const [showAttentionDetails, setShowAttentionDetails] = useState(false);
  const [customerIssueFilter, setCustomerIssueFilter] = useState("All");
  const [anomalyData, setAnomalyData] = useState([]);
  const [showAnomalyDetails, setShowAnomalyDetails] = useState(false);
const [anomalyPage, setAnomalyPage] = useState(1);
const [anomalySearch, setAnomalySearch] = useState("");
const [anomalyTypeFilter, setAnomalyTypeFilter] = useState("All");
const [anomalyStatusFilter, setAnomalyStatusFilter] = useState("All");

const anomalyRowsPerPage = 5;

useEffect(() => {
  if (showAnomalyDetails && activePage === "anomaly") {
    document.getElementById("anomaly-details-table")
      ?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
  }
}, [showAnomalyDetails, activePage]);

useEffect(() => {
  setAnomalyPage(1);
}, [anomalySearch, anomalyTypeFilter, anomalyStatusFilter]);
  const [anomalyLoading, setAnomalyLoading] = useState(false);
  const [anomalyError, setAnomalyError] = useState("");
  const [anomalyReviewStatuses, setAnomalyReviewStatuses] = useState({});
  const [selectedAnomaly, setSelectedAnomaly] = useState(null);
  const [anomalySaving, setAnomalySaving] = useState(false);
  const [anomalyTotalTransactions, setAnomalyTotalTransactions] = useState(0);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "inventory"),
      (snapshot) => {
        const products = snapshot.docs
          .map((doc) => ({
            id: doc.id,
            ...doc.data(),
          }))
          .filter((product) => product.Is_Deleted !== true);

        setInventoryData(
          products.sort((a, b) =>
            String(a.Product_Name || "").localeCompare(
              String(b.Product_Name || "")
            )
          )
        );
      },
      (error) => {
        console.error("Error fetching admin inventory:", error);
      }
    );

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "orders"),
      (snapshot) => {
        const orderList = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));

        const sortedOrders = orderList.sort((a, b) => {
          const dateA = new Date(
            `${a.Order_Date || ""} ${a.Order_Time || "00:00"}`
          );

          const dateB = new Date(
            `${b.Order_Date || ""} ${b.Order_Time || "00:00"}`
          );

          return (dateB.getTime() || 0) - (dateA.getTime() || 0);
        });

        setOrders(sortedOrders);
      },
      (error) => {
        console.error("Error fetching admin orders:", error);
      }
    );

    return () => unsubscribe();
  }, []);
  const [forecastData, setForecastData] = useState([]);
  const [forecastLoading, setForecastLoading] = useState(true);
  const [forecastMonths, setForecastMonths] = useState(3);
  const [showForecastDetails, setShowForecastDetails] = useState(false);
  const [forecastPage, setForecastPage] = useState(1);
  const [forecastDemandFilter, setForecastDemandFilter] = useState("All");

  const forecastRowsPerPage = 5;
  const [selectedForecastProduct, setSelectedForecastProduct] = useState("all");
  const [forecastStart, setForecastStart] = useState("");
  const [forecastEnd, setForecastEnd] = useState("");

  const formatForecastDate = (dateString) => {
    if (!dateString) return "";

    return new Date(`${dateString}T00:00:00`).toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
    });
  };

  useEffect(() => {
    setForecastLoading(true);

    fetch(
      `http://127.0.0.1:5000/predict-demand?months=${forecastMonths}`
    )
      .then((response) => response.json())
      .then((result) => {
        setForecastData(result.data || []);
        setForecastStart(result.forecast_start || "");
        setForecastEnd(result.forecast_end || "");
        setForecastLoading(false);
      })
      .catch((error) => {
        console.error("Error fetching forecast:", error);
        setForecastLoading(false);
      });

}, [forecastMonths]);

    const forecastSummary = Object.values(
      forecastData.reduce((acc, item) => {
        const code = item.Product_Code;
        const qty = Number(item.Predicted_Quantity) || 0;

        if (!acc[code]) {
          acc[code] = {
            Product_Code: code,
            Predicted_Quantity: 0,
          };
        }

        acc[code].Predicted_Quantity += qty;

        return acc;
      }, {})
    ).sort(
      (a, b) => b.Predicted_Quantity - a.Predicted_Quantity
    );

    
    
      const getDemandCategory = (qty) => {
        if (qty >= 100) return "High";
        if (qty >= 50) return "Medium";
        return "Low";
      };

      const highDemandCount = forecastSummary.filter(
        (item) => item.Predicted_Quantity >= 100
      ).length;

      const mediumDemandCount = forecastSummary.filter(
        (item) =>
          item.Predicted_Quantity >= 50 &&
          item.Predicted_Quantity < 100
      ).length;

      const lowDemandCount = forecastSummary.filter(
        (item) => item.Predicted_Quantity < 50
      ).length;

      const highestDemandProduct = forecastSummary[0];


    
    const monthlyForecast = Object.values(
        forecastData.reduce((acc, item) => {
          const date = item.Date;
          if (!date) return acc;

          if (!acc[date]) {
            acc[date] = {
              date,
              quantity: 0,
            };
          }

          acc[date].quantity += Number(item.Predicted_Quantity) || 0;

          return acc;
        }, {})
      ).sort((a, b) => a.date.localeCompare(b.date));

      const maxMonthlyDemand = Math.max(
        ...monthlyForecast.map((item) => item.quantity),
        1
      );
      const chartMax = 100;

    const topProducts = forecastSummary.filter(
  (item) =>
    forecastDemandFilter === "All" ||
    getDemandCategory(item.Predicted_Quantity) === forecastDemandFilter
);

const totalForecastPages = Math.max(
  1,
  Math.ceil(topProducts.length / forecastRowsPerPage)
);

const currentForecastPage = Math.min(
  forecastPage,
  totalForecastPages
);

useEffect(() => {
  setForecastPage(1);
}, [forecastMonths, forecastDemandFilter]);

useEffect(() => {
  if (showForecastDetails && activePage === "forecast") {
    document.getElementById("forecast-details-table")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }
}, [showForecastDetails, activePage]);

    const highestMonthlyProduct =
  highestDemandProduct?.Product_Code || "-";

// OPERATIONAL RISK - DATA FROM FIREBASE
const operationalRisks = orders.flatMap((order) => {
  const risks = [];

  if (order.Delivery_Status === "Canceled") {
    risks.push({
      Order_ID: order.Order_ID,
      Customer_Name: order.Customer_Name || "-",
      Risk_Type: "Order Cancellation",
      Risk_Level: "High",
      Date_Detected: order.Delivery_Updated_At || "",
      Status: "Active",
    });
  }

  if (order.Delivery_Status === "Delivery Delayed") {
    risks.push({
      Order_ID: order.Order_ID,
      Customer_Name: order.Customer_Name || "-",
      Risk_Type: "Delivery Delay",
      Risk_Level: "Medium",
      Date_Detected: order.Delivery_Updated_At || "",
      Status: "Active",
    });
  }

  if (order.Order_Status === "Hold") {
    risks.push({
      Order_ID: order.Order_ID,
      Customer_Name: order.Customer_Name || "-",
      Risk_Type: "Stock Shortage",
      Risk_Level: "High",
      Date_Detected: order.Processed_At || "",
      Status: "Active",
    });
  }

  if (order.Delivery_Status === "Returned") {
    risks.push({
      Order_ID: order.Order_ID,
      Customer_Name: order.Customer_Name || "-",
      Risk_Type: "Returns",
      Risk_Level: "Medium",
      Date_Detected: order.Delivery_Updated_At || "",
      Status: "Active",
    });
  }

  return risks;
});

// CUSTOMER ANALYTICS - GROUP CUSTOMER ORDERS
const customerMap = new Map();

orders.forEach((order) => {
  const customerName = String(order.Customer_Name || "").trim();
  const phone = String(order.Phone_Number || "").trim();

  if (!customerName) return;

  const customerKey = phone || customerName.toLowerCase();

  if (!customerMap.has(customerKey)) {
    customerMap.set(customerKey, {
      Customer_ID: customerKey,
      Customer_Name: customerName,
      Total_Orders: 0,
      Cancelled_Orders: 0,
      Returned_Orders: 0,
      Last_Order: "",
    });
  }

  const customer = customerMap.get(customerKey);

  customer.Total_Orders += 1;

  if (
    ["Canceled", "Cancelled"].includes(order.Delivery_Status) ||
    ["Canceled", "Cancelled"].includes(order.Order_Status)
  ) {
    customer.Cancelled_Orders += 1;
  }

  if (order.Delivery_Status === "Returned") {
    customer.Returned_Orders += 1;
  }

  const orderDate = String(order.Order_Date || "");

  if (orderDate > customer.Last_Order) {
    customer.Last_Order = orderDate;
  }
});

const customerData = Array.from(customerMap.values());



const dashboardChartData = Object.entries(
  orders.reduce((acc, order) => {
    const date = String(order.Order_Date || "");

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return acc;
    }

    let key = date;

    if (dashboardChartPeriod === "Monthly") {
      key = date.slice(0, 7) + "-01";
    }

    if (dashboardChartPeriod === "Weekly") {
      const weekStart = new Date(`${date}T00:00:00Z`);
      const day = weekStart.getUTCDay();
      const diff = (day + 6) % 7;

      weekStart.setUTCDate(weekStart.getUTCDate() - diff);
      key = weekStart.toISOString().slice(0, 10);
    }

    acc[key] = (acc[key] || 0) + 1;

    return acc;
  }, {})
)
  .sort(([a], [b]) => a.localeCompare(b))
  .slice(
    dashboardChartPeriod === "Daily"
      ? -31
      : dashboardChartPeriod === "Weekly"
      ? -8
      : -6
  )
  .map(([date, total]) => ({
    month: new Date(`${date}T00:00:00`).toLocaleDateString(
      "en-GB",
      dashboardChartPeriod === "Monthly"
        ? { month: "short", year: "2-digit" }
        : { day: "numeric", month: "short" }
    ),
    total,
  }));



const dashboardPendingOrders = orders.filter((order) =>
  [
    "New Order",
    "Processing",
    "Preparing",
    "Prepared",
    "Waiting QC",
    "Hold",
    "Rejected by QC",
    "QC Approved",
    "Ready for Delivery"
  ].includes(order.Order_Status) &&
  !["Delivered", "Canceled", "Cancelled", "Returned"].includes(
    order.Delivery_Status
  )
);

const dashboardLowStockItems = inventoryData.filter((item) => {
  const available = Number(item.Available_Stock || 0);
  const reorder = Number(item.Reorder_Level || 0);

  return available <= reorder;
});

const filteredOrders = orders.filter((order) => {
  const keyword = orderSearch.trim().toLowerCase();

  const matchesStatus =
    orderStatusFilter === "All" ||
    order.Order_Status === orderStatusFilter ||
    (orderStatusFilter === "Delivered" &&
      order.Delivery_Status === "Delivered") ||
    (orderStatusFilter === "Canceled" &&
      order.Delivery_Status === "Canceled");

  const orderDate = new Date(`${order.Order_Date}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let matchesDate = true;

  if (orderDateFilter !== "All") {
    if (Number.isNaN(orderDate.getTime())) {
      matchesDate = false;
    } else if (orderDateFilter === "Custom") {
      const startDate = customStartDate
        ? new Date(`${customStartDate}T00:00:00`)
        : null;

      const endDate = customEndDate
        ? new Date(`${customEndDate}T00:00:00`)
        : null;

      matchesDate =
        (!startDate || orderDate >= startDate) &&
        (!endDate || orderDate <= endDate);
    } else {
      const startDate = new Date(today);

      if (orderDateFilter === "1week") {
        startDate.setDate(startDate.getDate() - 7);
      } else if (orderDateFilter === "1month") {
        startDate.setMonth(startDate.getMonth() - 1);
      } else if (orderDateFilter === "3months") {
        startDate.setMonth(startDate.getMonth() - 3);
      } else if (orderDateFilter === "6months") {
        startDate.setMonth(startDate.getMonth() - 6);
      }

      matchesDate = orderDate >= startDate && orderDate <= today;
    }
  }

  const productNames = (order.items || [])
    .map((item) =>
      `${item.Product_Name || ""} ${item.Product_Code || ""}`
    )
    .join(" ")
    .toLowerCase();

  return (
    (
      String(order.Order_ID || order.id || "")
        .toLowerCase().includes(keyword) ||
      String(order.Customer_Name || "")
        .toLowerCase().includes(keyword) ||
      productNames.includes(keyword)
    ) &&
    matchesStatus &&
    matchesDate
  );
});

const totalOrderPages = Math.max(
  1,
  Math.ceil(filteredOrders.length / orderRowsPerPage)
);

const currentOrderPage = Math.min(orderPage, totalOrderPages);

const dashboardHighRisks = operationalRisks.filter(
  (risk) => risk.Risk_Level === "High"
);

const dashboardStableStock = inventoryData.filter((item) => {
  const available = Number(item.Available_Stock || 0);
  const reorder = Number(item.Reorder_Level || 0);
  const safety = Number(item.Safety_Stock || 0);

  return available > Math.max(reorder, safety, 0);
});


const inventoryHealthData = [
  {
    name: "Stable",
    value: inventoryData.filter((item) => {
      const available = Number(item.Available_Stock || 0);
      const safety = Number(item.Safety_Stock || 0);
      const reorder = Number(item.Reorder_Level || 0);

      return available > Math.max(0, safety, reorder);
    }).length,
    color: "#619E83",
  },
  {
    name: "Low Stock",
    value: inventoryData.filter((item) => {
      const available = Number(item.Available_Stock || 0);
      const safety = Number(item.Safety_Stock || 0);
      const reorder = Number(item.Reorder_Level || 0);

      return available > Math.max(0, safety) && available <= reorder;
    }).length,
    color: "#E7AC58",
  },
  {
    name: "Critical / Out of Stock",
    value: inventoryData.filter((item) => {
      const available = Number(item.Available_Stock || 0);
      const safety = Number(item.Safety_Stock || 0);

      return available <= Math.max(0, safety);
    }).length,
    color: "#D65B68",
  },
];

const pendingOrderPercentage = orders.length > 0
  ? Math.round(
      (dashboardPendingOrders.length / orders.length) * 100
    )
  : 0;

const otherOrderCount =
  orders.length - dashboardPendingOrders.length;

const highRiskCount = operationalRisks.filter(
  (risk) => risk.Risk_Level === "High"
).length;

const otherRiskCount =
  operationalRisks.length - highRiskCount;

const highRiskPercentage = operationalRisks.length > 0
  ? (highRiskCount / operationalRisks.length) * 100
  : 0;

const stockPredictions = inventoryData
  .map((product) => {
    const productCode = String(product.Product_Code || "")
      .trim()
      .toUpperCase();

    const nextMonth = forecastData
      .filter(
        (item) =>
          String(item.Product_Code || "").trim().toUpperCase() ===
          productCode
      )
      .sort((a, b) => a.Date.localeCompare(b.Date))[0];

    if (!nextMonth) return null;

    const predictedDemand = Math.max(
      0,
      Math.ceil(Number(nextMonth.Predicted_Quantity) || 0)
    );

    const availableStock = Number(product.Available_Stock) || 0;
    const safetyStock = Number(product.Safety_Stock) || 0;

    const restock = Math.max(
      0,
      predictedDemand + safetyStock - availableStock
    );

    return {
      Product_Code: product.Product_Code,
      Product_Name: product.Product_Name,
      Available_Stock: availableStock,
      Predicted_Demand: predictedDemand,
      Safety_Stock: safetyStock,
      Restock: restock,
    };
  })
    .filter((item) => item !== null)
    .sort((a, b) => b.Restock - a.Restock);

    const stockReplenishmentAlerts = stockPredictions.filter(
      (item) => item.Restock > 0
    );


const filteredInventory = inventoryData.filter((item) => {
  const keyword = inventorySearch.trim().toLowerCase();

  const matchesSearch =
    String(item.Product_Code || "").toLowerCase().includes(keyword) ||
    String(item.Product_Name || "").toLowerCase().includes(keyword);

  const available = Number(item.Available_Stock || 0);
  const safety = Number(item.Safety_Stock || 0);
  const reorder = Number(item.Reorder_Level || 0);

  let status = "In Stock";

  if (available <= 0) {
    status = "Out of Stock";
  } else if (available <= safety) {
    status = "Critical";
  } else if (available <= reorder) {
    status = "Low Stock";
  }

  return (
    matchesSearch &&
    (inventoryStatusFilter === "All" ||
      inventoryStatusFilter === status)
  );
});

const selectedInventoryProducts = filteredInventory.filter((item) => {
  const available = Number(item.Available_Stock || 0);
  const safety = Number(item.Safety_Stock || 0);
  const reorder = Number(item.Reorder_Level || 0);

  if (activeInventoryCard === "available") {
    return available > 0;
  }

  if (activeInventoryCard === "attention") {
    return available <= Math.max(0, safety, reorder);
  }

  return true;
});

const totalInventoryPages = Math.max(
  1,
  Math.ceil(selectedInventoryProducts.length / inventoryRowsPerPage)
);

const currentInventoryPage = Math.min(
  inventoryPage,
  totalInventoryPages
);

useEffect(() => {
  setInventoryPage(1);
}, [
  activeInventoryCard,
  inventorySearch,
  inventoryStatusFilter
]);

useEffect(() => {
  const fetchCustomerSegmentation = async () => {
    try {
      const response = await fetch(
        "http://127.0.0.1:5000/customer-segmentation"
      );

      if (!response.ok) {
        throw new Error("Failed to fetch customer segmentation");
      }

      const result = await response.json();

      setCustomerSegmentation(result.data || []);
      setCustomerSegmentCounts(result.segment_counts || {});
    } catch (error) {
      console.error("Customer Segmentation API Error:", error);
    }
  };

  fetchCustomerSegmentation();

  }, []);

const filteredCustomerSegmentation = customerSegmentation.filter((customer) => {
  const keyword = customerSearch.toLowerCase().trim();

  const matchSearch = String(customer.Customer_Name || "")
    .toLowerCase()
    .includes(keyword);

  const matchSegment =
    customerSegmentFilter === "All" ||
    customer.Segment === customerSegmentFilter;

  let matchCategory = true;

  if (customerIssueFilter === "Normal") {
    matchCategory = customer.Segment === "Normal Customers";
  } else if (customerIssueFilter === "Anomalies") {
    matchCategory = customer.Order_Anomalies === true;
  } else if (customerIssueFilter === "DeliveryIssues") {
    matchCategory = customer.Order_Delivery_Issues === true;
  }

  return matchSearch && matchSegment && matchCategory;
});

const totalCustomerPages = Math.max(
  1,
  Math.ceil(
    filteredCustomerSegmentation.length / customerRowsPerPage
  )
);

const currentCustomerPage = Math.min(
  customerPage,
  totalCustomerPages
);

useEffect(() => {
  setCustomerPage(1);
}, [customerSearch, customerSegmentFilter, customerIssueFilter]);

useEffect(() => {
  const fetchAnomalies = async () => {
    setAnomalyLoading(true);
    setAnomalyError("");

    try {
      const response = await fetch(
        "http://127.0.0.1:5000/anomaly-detection-v2"
      );

      if (!response.ok) {
        throw new Error("Failed to fetch anomaly detection results");
      }

      const result = await response.json();

      setAnomalyData(result.data || []);
      setAnomalyTotalTransactions(result.total_orders || 0);
    } catch (error) {
      console.error("Anomaly Detection API Error:", error);
      setAnomalyError(error.message);
    } finally {
      setAnomalyLoading(false);
    }
  };

  fetchAnomalies();
}, []);

useEffect(() => {
  const unsubscribe = onSnapshot(
    collection(db, "anomaly_reviews"),
    (snapshot) => {
      const statuses = {};

      snapshot.forEach((document) => {
        statuses[document.id] = document.data().Status || "Detected";
      });

      setAnomalyReviewStatuses(statuses);
    },
    (error) => {
      console.error("Anomaly Reviews Firebase Error:", error);
    }
  );

  return () => unsubscribe();
}, []);

const anomalyCategoryCounts = {
  quantity: anomalyData.filter((item) =>
    item.Anomaly_Reason?.includes("Unusually high order quantity")
  ).length,

  frequency: anomalyData.filter((item) =>
    item.Anomaly_Reason?.includes("Frequent orders within 7 days")
  ).length,

  combined: anomalyData.filter((item) =>
    item.Anomaly_Reason?.includes("Unusually high order quantity") &&
    item.Anomaly_Reason?.includes("Frequent orders within 7 days")
  ).length,

  other: anomalyData.filter((item) =>
    item.Anomaly_Reason === "Unusual order pattern"
  ).length,
};

const updateAnomalyStatus = async (anomaly, newStatus) => {
  const anomalyId = String(anomaly.Order_ID || "").trim();

  if (!anomalyId || anomalySaving) return;

  try {
    setAnomalySaving(true);

    await setDoc(
      doc(db, "anomaly_reviews", anomalyId),
      {
        Order_ID: anomalyId,
        Status: newStatus,
        Updated_At: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (error) {
    console.error("Failed to update anomaly status:", error);
    alert("Failed to update anomaly status.");
  } finally {
    setAnomalySaving(false);
  }
};

const anomalyUnderReviewCount = anomalyData.filter(
  (anomaly) =>
    anomalyReviewStatuses[String(anomaly.Order_ID)] === "Under Review"
).length;

const anomalyResolvedCount = anomalyData.filter(
  (anomaly) =>
    anomalyReviewStatuses[String(anomaly.Order_ID)] === "Resolved"
).length;

const anomalyDetectionRate =
  anomalyTotalTransactions > 0
    ? (anomalyData.length / anomalyTotalTransactions) * 100
    : 0;

const anomalyChartData = [
  {
    name: "High Order Quantity",
    value: anomalyCategoryCounts.quantity,
    color: "#75465D",
  },
  {
    name: "Frequent Orders",
    value: anomalyCategoryCounts.frequency,
    color: "#D9A64D",
  },
  {
    name: "Combined Patterns",
    value: anomalyCategoryCounts.combined,
    color: "#C94B65",
  },
  {
    name: "Other Anomalies",
    value: anomalyCategoryCounts.other,
    color: "#B9A6B0",
  },
];

const filteredAnomalies = anomalyData
  .map((anomaly, index) => ({
    ...anomaly,
    displayId: `ANM${String(index + 1).padStart(4, "0")}`,
  }))
  .filter((anomaly) => {
    const keyword = anomalySearch.trim().toLowerCase();

    const matchSearch = [
      anomaly.displayId,
      anomaly.Order_ID,
      anomaly.Customer_Name,
    ].some(value =>
      String(value || "").toLowerCase().includes(keyword)
    );

    const reason = anomaly.Anomaly_Reason || "";

    const highQuantity =
      reason.includes("Unusually high order quantity");

    const frequentOrders =
      reason.includes("Frequent orders within 7 days");

    const matchType =
      anomalyTypeFilter === "All" ||
      (anomalyTypeFilter === "Quantity" && highQuantity) ||
      (anomalyTypeFilter === "Frequency" && frequentOrders) ||
      (anomalyTypeFilter === "Combined" &&
        highQuantity && frequentOrders) ||
      (anomalyTypeFilter === "Other" &&
        !highQuantity && !frequentOrders);

    const status =
      anomalyReviewStatuses[String(anomaly.Order_ID)] ||
      "Detected";

    const matchStatus =
      anomalyStatusFilter === "All" ||
      status === anomalyStatusFilter;

    return matchSearch && matchType && matchStatus;
  });

const totalAnomalyPages = Math.max(
  1,
  Math.ceil(filteredAnomalies.length / anomalyRowsPerPage)
);

const currentAnomalyPage = Math.min(
  anomalyPage,
  totalAnomalyPages
);

const filteredRiskRows = [...operationalRisks]
  .sort((a, b) =>
    (Date.parse(b.Date_Detected) || 0) -
    (Date.parse(a.Date_Detected) || 0)
  )
  .map((risk, index) => ({
    ...risk,
    displayId: `RSK${String(index + 1).padStart(4, "0")}`,
  }))
  .filter((risk) => {
    const keyword = riskSearch.trim().toLowerCase();

    const matchSearch = [
      risk.displayId,
      risk.Order_ID,
      risk.Customer_Name,
    ].some(value =>
      String(value || "").toLowerCase().includes(keyword)
    );

    const matchType =
      riskTypeFilter === "All" ||
      risk.Risk_Type === riskTypeFilter;

    const matchLevel =
      riskLevelFilter === "All" ||
      risk.Risk_Level === riskLevelFilter;

    return matchSearch && matchType && matchLevel;
  });

const totalRiskPages = Math.max(
  1,
  Math.ceil(filteredRiskRows.length / riskRowsPerPage)
);

const currentRiskPage = Math.min(riskPage, totalRiskPages);

const generateReport = (action) => {
  setShowReportMenu(false);

  if (
    (["forecast", "inventory"].includes(activePage) && forecastLoading) ||
    (activePage === "anomaly" && (anomalyLoading || anomalyError))
  ) {
    alert("Report data is not ready.");
    return;
  }

  const pdf = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
  });

  const generatedDate = new Date().toLocaleString("en-GB");

  let title = "";
  let summary = [];
  let tables = [];

  switch (activePage) {
    case "dashboard":
      title = "Admin Dashboard Report";

      summary = [
        ["Total Orders", orders.length],
        ["Pending Orders", dashboardPendingOrders.length],
        ["Total Products", inventoryData.length],
        ["Low & Critical Stock", dashboardLowStockItems.length],
        ["High Demand Products", highDemandCount],
        ["Detected Anomalies", anomalyData.length],
        ["Total Customers Analysed", customerSegmentation.length],
        ["Operational Risks", operationalRisks.length],
        ["High Risks", highRiskCount],
      ];

      tables = [{
        title: "Order Overview - " + dashboardChartPeriod,
        head: ["Period", "Total Orders"],
        body: dashboardChartData.map(item => [
          item.month,
          item.total,
        ]),
      }];
      break;

    case "orders":
      title = "Order Management Report";

      summary = [
        ["Total Orders", orders.length],
        ["Pending Orders", dashboardPendingOrders.length],
        ["Delivered Orders", orders.filter(
          o => o.Delivery_Status === "Delivered"
        ).length],
      ];

      tables = [{
        title: "Order Details",
        head: [
          "Order ID", "Customer", "Products",
          "Quantity", "Date", "Order Status",
          "Delivery Status"
        ],
        body: orders.map(o => [
          o.Order_ID || o.id,
          o.Customer_Name || "-",
          (o.items || []).map(
            i => i.Product_Name || i.Product_Code
          ).join(", ") || "-",
          (o.items || []).reduce(
            (total, i) => total + Number(i.Quantity || 0), 0
          ),
          o.Order_Date || "-",
          o.Order_Status || "New Order",
          o.Delivery_Status || "-",
        ]),
      }];
      break;

    case "forecast":
      title = "Demand Forecasting Report";

      summary = [
        ["Forecast Period", `${forecastMonths} Month(s)`],
        ["Date Range", `${forecastStart} - ${forecastEnd}`],
        ["Total Products", forecastSummary.length],
        ["High Demand", highDemandCount],
        ["Medium Demand", mediumDemandCount],
        ["Low Demand", lowDemandCount],
      ];

      tables = [{
        title: "Product Demand Forecast",
        head: ["Product Code", "Predicted Demand", "Demand Level"],
        body: forecastSummary.map(item => [
          item.Product_Code,
          Number(item.Predicted_Quantity).toFixed(2),
          getDemandCategory(item.Predicted_Quantity),
        ]),
      }, {
        title: "Monthly Product Forecast",
        head: ["Product Code", "Forecast Date", "Predicted Demand"],
        body: forecastData.map(item => [
          item.Product_Code,
          item.Date,
          Number(item.Predicted_Quantity || 0).toFixed(2),
        ]),
      }];
      break;

    case "inventory":
      title = "Stock Prediction Report";

      summary = [
        ["Total Products", inventoryData.length],
        ["Available Stock", inventoryData.reduce(
          (total, item) => total + Number(item.Available_Stock || 0), 0
        )],
        ["Products Requiring Restock", stockReplenishmentAlerts.length],
      ];

      tables = [{
        title: "Product Inventory",
        head: [
          "Product Code", "Product Name", "Current Stock",
          "Reserved", "Available", "Safety Stock", "Minimum Stock"
        ],
        body: inventoryData.map(item => [
          item.Product_Code,
          item.Product_Name,
          item.Current_Stock || 0,
          item.Reserved_Stock || 0,
          item.Available_Stock || 0,
          item.Safety_Stock || 0,
          item.Reorder_Level || 0,
        ]),
      }, {
        title: "AI Stock Prediction - Next Month",
        head: [
          "Product Code", "Product Name", "Available",
          "Predicted Demand", "Safety Stock", "Restock"
        ],
        body: stockPredictions.map(item => [
          item.Product_Code,
          item.Product_Name,
          item.Available_Stock,
          item.Predicted_Demand,
          item.Safety_Stock,
          item.Restock,
        ]),
      }];
      break;

    case "customer":
      title = "Customer Analytics Report";

      summary = [
        ["Total Customers Analysed", customerSegmentation.length],
        ["Normal Customers", customerNormalCount],
        ["Requires Attention", customerAttentionCount],
      ];

      tables = [{
        title: "Customer Segmentation",
        head: [
          "Customer", "Segment", "Total Orders",
          "Anomaly Orders", "Issue Orders"
        ],
        body: customerSegmentation.map(item => [
          item.Customer_Name,
          item.Segment,
          item.Total_Orders,
          item.Anomaly_Orders,
          item.Issue_Orders,
        ]),
      }];
      break;

    case "anomaly":
      title = "Anomaly Detection Report";

      summary = [
        ["Total Transactions", anomalyTotalTransactions],
        ["Detected Anomalies", anomalyData.length],
        ["Detection Rate", `${anomalyDetectionRate.toFixed(1)}%`],
        ["Under Review", anomalyUnderReviewCount],
        ["Resolved", anomalyResolvedCount],
      ];

      tables = [{
        title: "Anomaly Monitoring",
        head: [
          "Order ID", "Customer", "Anomaly Reason",
          "Score", "Date", "Status"
        ],
        body: anomalyData.map(item => [
          item.Order_ID,
          item.Customer_Name,
          item.Anomaly_Reason || "Unusual order pattern",
          Number(item.Anomaly_Score).toFixed(4),
          item.Order_Date,
          anomalyReviewStatuses[String(item.Order_ID)] || "Detected",
        ]),
      }];
      break;

    case "risk":
      title = "Operational Risk Report";

      summary = [
        ["Total Risk Incidents", operationalRisks.length],
        ["High Risk", highRiskCount],
        ["Medium Risk", operationalRisks.filter(
          r => r.Risk_Level === "Medium"
        ).length],
      ];

      tables = [{
        title: "Risk Monitoring",
        head: [
          "Order ID", "Customer", "Risk Type",
          "Risk Level", "Date Detected", "Status"
        ],
        body: operationalRisks.map(item => [
          item.Order_ID,
          item.Customer_Name,
          item.Risk_Type,
          item.Risk_Level,
          item.Date_Detected || "-",
          item.Status,
        ]),
      }];
      break;

    default:
      return;
  }

  // PDF HEADER
  pdf.setFillColor(41, 9, 22);
  pdf.rect(0, 0, 297, 34, "F");

  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(22);
  pdf.setFont("helvetica", "bold");
  pdf.text("KasyTrack 360", 14, 13);

  pdf.setFontSize(14);
  pdf.text(title, 14, 25);

  pdf.setTextColor(80, 80, 80);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.text(`Generated: ${generatedDate}`, 14, 43);
  pdf.text("Generated by: Admin (admin001)", 14, 49);

  // REPORT SUMMARY
  autoTable(pdf, {
    startY: 56,
    head: [["Summary", "Value"]],
    body: summary,
    theme: "striped",
    headStyles: {
      fillColor: [117, 70, 93],
      textColor: 255,
    },
    styles: {
      fontSize: 10,
      cellPadding: 3,
    },
    margin: { left: 14, right: 14, bottom: 18 },
  });

  // REPORT TABLES
  tables.forEach(table => {
    let startY = pdf.lastAutoTable.finalY + 14;

    if (startY > 170) {
      pdf.addPage();
      startY = 20;
    }

    pdf.setTextColor(57, 33, 46);
    pdf.setFontSize(12);
    pdf.setFont("helvetica", "bold");
    pdf.text(table.title, 14, startY);

    autoTable(pdf, {
      startY: startY + 5,
      head: [table.head],
      body: table.body.length
        ? table.body
        : [table.head.map((_, i) =>
            i === 0 ? "No records available" : "-"
          )],
      theme: "striped",
      headStyles: {
        fillColor: [117, 70, 93],
        textColor: 255,
      },
      styles: {
        fontSize: 9,
        cellPadding: 3,
        overflow: "linebreak",
      },
      margin: { left: 14, right: 14, top: 15, bottom: 18 },
    });
  });

  // FOOTER & PAGE NUMBER
  const totalPages = pdf.getNumberOfPages();

  for (let i = 1; i <= totalPages; i++) {
    pdf.setPage(i);
    pdf.setDrawColor(220, 205, 215);
    pdf.line(14, 195, 283, 195);

    pdf.setFontSize(9);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(100, 100, 100);

    pdf.text("KasyTrack 360 | Confidential - Admin Use Only", 14, 201);
    pdf.text(`Page ${i} of ${totalPages}`, 283, 201, {
      align: "right",
    });
  }

  const filename =
    `KasyTrack 360_${title.replace(/\s+/g, "_")}_${new Date()
      .toISOString().slice(0, 10)}.pdf`;

  if (action === "download") {
    pdf.save(filename);
  } else {
    const url = URL.createObjectURL(pdf.output("blob"));
    const preview = window.open(url, "_blank");

    if (!preview) {
      URL.revokeObjectURL(url);
      alert("Please allow pop-ups to view the report.");
    } else {
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  }
};

const renderReportButton = () => (
  <div className="admin-report-wrapper">
    <button
      className="admin-report-btn"
      onClick={() => setShowReportMenu(!showReportMenu)}
    >
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      >
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6M8 13h8M8 17h8" />
      </svg>

      Report ▾
    </button>

    {showReportMenu && (
      <div className="admin-report-menu">
        <button onClick={() => generateReport("view")}>
          View Report
        </button>

        <button onClick={() => generateReport("download")}>
          Download as PDF
        </button>
      </div>
    )}
  </div>
);

return (
  <div className="admin-layout">
      <aside className="sidebar">
        <div>
          <h2 className="brand">KasyTrack 360</h2>

          
          <nav>
            {[
              ["dashboard", "Dashboard"],
              ["orders", "Order Management"],
              ["forecast", "Demand Forecasting"],
              ["inventory", "Stock Prediction"],
              ["anomaly", "Anomaly Detection"],
              ["customer", "Customer Analytics"],
              ["risk", "Operational Risk"],
            ].map(([page, label]) => (
              <a
                key={page}
                className={activePage === page ? "active" : ""}
                onClick={() => {
                  setFromDashboard(false);
                  setActivePage(page);

                  if (page === "inventory") {
                    setActiveInventoryCard("prediction");
                    setInventoryPage(1);
                  }
                }}
              >
                {label}
              </a>
            ))}
          </nav>

        </div>

        <button className="logout-btn" onClick={onLogout}>
          Logout
        </button>
      </aside>


      <div
        className={`main-content ${
          activePage === "dashboard"
            ? "dashboard-main"
            : activePage === "inventory"
            ? "inventory-main"
            : ""
        }`}
      >

        {fromDashboard && activePage !== "dashboard" && (
          <button
            className="back-dashboard-btn"
            onClick={backToDashboard}
          >
            ←
          </button>
        )}

        {/* =========================
            ADMIN DASHBOARD
        ========================== */}

        {activePage === "dashboard" && (
          <>
            <div className="topbar">
              <div>
                <div className="dashboard-date">
                  <div className="dashboard-date-top">
                    <svg
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="3" y="5" width="18" height="16" rx="2" />
                      <path d="M16 3v4M8 3v4M3 10h18" />
                    </svg>

                    <span>
                      {new Date().toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric"
                      })}
                    </span>
                  </div>

                  <span className="dashboard-day">
                    {new Date().toLocaleDateString("en-GB", {
                      weekday: "long"
                    })}
                  </span>
                </div>

                <svg
                  className="dashboard-header-wave"
                  viewBox="0 0 1400 100"
                  preserveAspectRatio="none"
                >
                  <path
                    d="M-90 110 Q230 -65 580 110 M820 110 Q1150 -65 1490 110"
                    stroke="#FFFFFF"
                    strokeWidth="45"
                    opacity="0.16"
                    fill="none"
                  />

                  <path
                    d="M-45 120 Q260 -35 630 120 M770 120 Q1160 -35 1450 120"
                    stroke="#FFFFFF"
                    strokeWidth="25"
                    opacity="0.13"
                    fill="none"
                  />
                </svg>

                <div className="dashboard-heading">
                  <h1>Admin Dashboard</h1>
                  <p>
                    Welcome back, Admin! Here's a quick update on your orders and inventory.
                  </p>
                </div>
              </div>

              <div className="admin-profile">
                 {renderReportButton()}
                <div className="profile-circle">
                  A
                </div>

                <div>
                  <strong>Admin</strong>
                  <p>admin001</p>
                </div>
              </div>
            </div>


            
          <div className="dashboard-scroll-content new-dashboard-content">

          {/* ORDER OVERVIEW & INVENTORY HEALTH */}

          <div className="dashboard-overview-grid">

            <div className="panel overview-panel">

              <div className="dashboard-chart-header">
                <h3>
                  {showRecentOrders ? "Recent Orders" : "Order Overview"}
                </h3>

                <div className="dashboard-overview-controls">

                  <button
                    className={`dashboard-recent-btn ${
                      showRecentOrders ? "recent-active" : ""
                    }`}
                    onClick={() => setShowRecentOrders(!showRecentOrders)}
                  >
                    Recent
                  </button>

                  <select
                    className="dashboard-chart-select"
                    value={dashboardChartPeriod}
                    onClick={() => setShowRecentOrders(false)}
                    onChange={(e) => {
                      setDashboardChartPeriod(e.target.value);
                      setShowRecentOrders(false);
                    }}
                  >
                    <option value="Daily">Daily</option>
                    <option value="Weekly">Weekly</option>
                    <option value="Monthly">Monthly</option>
                  </select>

                </div>
              </div>

              <div className="overview-stat-row">

                <div className="overview-stat">
                  <p>Total Orders</p>
                  <h2>{orders.length}</h2>
                </div>

                <div className="overview-stat pending-stat">
                  <p>Pending Orders</p>
                  <h2>{dashboardPendingOrders.length}</h2>
                </div>

              </div>

              <div className="overview-chart-content">

                {showRecentOrders ? (

                  <div className="recent-orders-content">
                    <table>
                      <thead>
                        <tr>
                          <th>Order ID</th>
                          <th>Customer</th>
                          <th>Order Date</th>
                          <th>Status</th>
                        </tr>
                      </thead>

                      <tbody>
                        {orders.length === 0 ? (
                          <tr>
                            <td colSpan={4}>No orders available.</td>
                          </tr>
                        ) : (
                          orders.slice(0, 5).map((order) => (
                            <tr key={order.id}>
                              <td>{order.Order_ID || order.id}</td>
                              <td>{order.Customer_Name || "-"}</td>
                              <td>{order.Order_Date || "-"}</td>
                              <td>{order.Order_Status || "New Order"}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                        <div className="recent-orders-footer">
                          <button
                            className="go-to-orders-btn"
                            onClick={() => openFromDashboard("orders")}
                          >
                            Go to Order Management →
                          </button>
                        </div>

                  </div>

                ) : dashboardChartData.length === 0 ? (

                  <p>No order data available.</p>

                ) : (

                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dashboardChartData}>

                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="#E5D5DD"
                      />

                      <XAxis
                        dataKey="month"
                        tick={{ fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />

                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />

                      <Tooltip />

                      <Bar
                        dataKey="total"
                        name="Total Orders"
                        fill="#75465D"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={65}
                      />

                    </BarChart>
                  </ResponsiveContainer>

                )}

              </div>
            </div>

            {/* INVENTORY HEALTH */}

            <div
              className="panel inventory-health-panel clickable-health-panel"
              onClick={() => openFromDashboard("inventory")}
            >

              <div className="inventory-health-header">
                <h3>Inventory Health</h3>
                <span>↗</span>
              </div>

              <div className="inventory-health-chart">

                {inventoryData.length > 0 && (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={inventoryHealthData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius="65%"
                        outerRadius="90%"
                        stroke="none"
                      >
                        {inventoryHealthData.map((item) => (
                          <Cell
                            key={item.name}
                            fill={item.color}
                          />
                        ))}
                      </Pie>

                      <Tooltip />

                    </PieChart>
                  </ResponsiveContainer>
                )}

                <div className="inventory-health-center">
                  <h2>{inventoryData.length}</h2>
                  <p>Total Products</p>
                </div>

              </div>

              <div className="inventory-health-legend">

                {inventoryHealthData.map((item) => (
                  <div className="health-legend-row" key={item.name}>

                    <span
                      className="health-legend-dot"
                      style={{ backgroundColor: item.color }}
                    />

                    <span>{item.name}</span>

                    <strong>{item.value}</strong>

                  </div>
                ))}

              </div>
            </div>

          </div>

          {/* AI INTELLIGENCE OVERVIEW */}

          <div className="ai-intelligence-panel">

            <h3>AI Analytics Overview</h3>

            <div className="ai-intelligence-grid">

              <button
                className="ai-intelligence-card"
                onClick={() => openFromDashboard("forecast")}
              >
                <div className="ai-module-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 3v18h18" />
                    <path d="m7 14 5-5 4 4 5-7" />
                    <path d="M17 6h4v4" />
                  </svg>
                </div>

                <p>Demand Forecast</p>
                <h2>{forecastLoading ? "—" : forecastData.length === 0 ? "—" : highDemandCount}</h2>
                <span>High Demand Products</span>
                <div className="ai-card-link">
                  View Details <span>↗</span>
                </div>
              </button>

              <button
                className="ai-intelligence-card"
                onClick={() => openFromDashboard("customer")}
              >
                <div className="ai-module-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="9" cy="7" r="4" />
                    <path d="M2 21v-3a7 7 0 0 1 14 0v3" />
                    <path d="M17 3a4 4 0 0 1 0 8M19 14a6 6 0 0 1 3 5v2" />
                  </svg>
                </div>

                <p>Customer Analytics</p>
                <h2>
                  {customerSegmentation.length === 0
                    ? "—"
                    : Object.keys(customerSegmentCounts).length}
                </h2>
                <span>Customer Segments</span>
                <div className="ai-card-link">
                  View Details <span>↗</span>
                </div>
              </button>

              <button
                className="ai-intelligence-card"
                onClick={() => openFromDashboard("anomaly")}
              >
                <div className="ai-module-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="10" cy="10" r="7" />
                    <path d="m15 15 6 6M10 6v5M10 14h.01" />
                  </svg>
                </div>

                <p>Anomaly Detection</p>
                <h2>
                  {anomalyLoading || anomalyError
                    ? "—"
                    : anomalyData.length}
                </h2>
                <span>Detected Anomalies</span>
                <div className="ai-card-link">
                  View Details <span>↗</span>
                </div>
              </button>

            </div>
          </div>

          {/* ORDER PROGRESS & OPERATIONAL RISK */}

          <div className="dashboard-progress-grid">

            <div className="panel dashboard-progress-panel">

              <h3>Order Progress</h3>

              <div className="progress-stat">
                <h2>{pendingOrderPercentage}%</h2>
                <span>Pending Orders</span>
              </div>

              <div className="dashboard-progress-track">

                <div
                  className="pending-progress-fill"
                  style={{ width: `${pendingOrderPercentage}%` }}
                />

              </div>

              <div className="progress-legend">
                <span>{dashboardPendingOrders.length} Pending</span>
                <span>{otherOrderCount} Others</span>
              </div>

            </div>

            <div
              className="panel dashboard-progress-panel"
              onClick={() => openFromDashboard("risk")}
            >

              <div className="inventory-health-header">
                <h3>Operational Risk</h3>
                <span>↗</span>
              </div>

              <div className="progress-stat">
                <h2>{operationalRisks.length}</h2>
                <span>Risk Incidents</span>
              </div>

              <div className="dashboard-risk-track">

                <div
                  className="high-risk-fill"
                  style={{ width: `${highRiskPercentage}%` }}
                >
                  <div className="risk-hover-tooltip">
                    <strong>High Risk</strong>

                    <span>
                      Canceled Orders: {
                        operationalRisks.filter(
                          r => r.Risk_Type === "Order Cancellation"
                        ).length
                      }
                    </span>

                    <span>
                      On Hold Orders: {
                        operationalRisks.filter(
                          r => r.Risk_Type === "Stock Shortage"
                        ).length
                      }
                    </span>
                  </div>
                </div>

                <div
                  className="other-risk-fill"
                  style={{
                    width: `${
                      operationalRisks.length > 0
                        ? 100 - highRiskPercentage
                        : 0
                    }%`
                  }}
                >
                  <div className="risk-hover-tooltip">
                    <strong>Medium Risk</strong>

                    <span>
                      Delivery Delayed: {
                        operationalRisks.filter(
                          r => r.Risk_Type === "Delivery Delay"
                        ).length
                      }
                    </span>

                    <span>
                      Returned Orders: {
                        operationalRisks.filter(
                          r => r.Risk_Type === "Returns"
                        ).length
                      }
                    </span>
                  </div>
                </div>

              </div>

              <div className="progress-legend">
                <span style={{ color: "#B91C1C" }}>
                  {highRiskCount} High Risk
                </span>

                <span style={{ color: "#B7791F" }}>
                  {otherRiskCount} Medium Risk
                </span>
              </div>

            </div>

          </div>

        </div>
        </>
        )}

        {/* =========================
            ORDER MANAGEMENT
        ========================== */}

        {activePage === "orders" && (
          <>
            <div className="topbar">
              <div>
                <h1>Order Management</h1>
              </div>

              <div className="admin-profile">
                {renderReportButton()}
                <div className="profile-circle">
                  A
                </div>

                <div>
                  <strong>Admin</strong>
                  <p>admin001</p>
                </div>
              </div>
            </div>

              <div className="order-filters">

                <input
                  type="text"
                  placeholder="Search Order ID, Customer or Product..."
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                />

                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                >
                  <option value="All">All Status</option>
                  <option value="New Order">New Order</option>
                  <option value="Processing">Processing</option>
                  <option value="Preparing">Preparing</option>
                  <option value="Prepared">Prepared</option>
                  <option value="Waiting QC">Waiting QC</option>
                  <option value="Hold">Waiting Stock</option>
                  <option value="Rejected by QC">Rejected by QC</option>
                  <option value="QC Approved">QC Approved</option>
                  <option value="Ready for Delivery">Ready for Delivery</option>
                  <option value="Delivered">Delivered</option>
                  <option value="Canceled">Canceled</option>
                </select>

                <select
                  value={orderDateFilter}
                  onChange={(e) => {
                    setOrderDateFilter(e.target.value);
                    setShowCustomDatePopup(true);
                  }}
                >
                  <option value="All">All Dates</option>
                  <option value="1week">Last 1 Week</option>
                  <option value="1month">Last 1 Month</option>
                  <option value="3months">Last 3 Months</option>
                  <option value="6months">Last 6 Months</option>
                  <option value="Custom">Custom Date</option>
                </select>

                {orderDateFilter === "Custom" && showCustomDatePopup && (
                  <div className="custom-date-popup">
                    <label>Start Date</label>
                    <input
                      type="date"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                    />

                    <label>End Date</label>
                    <input
                      type="date"
                      value={customEndDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                    />

                  <button
                    type="button"
                    className="custom-date-done"
                    onClick={() => setShowCustomDatePopup(false)}
                  >
                    Done
                  </button>

                  </div>
                )}

              </div>


              <div className="panel order-management-panel">
                <div className="bottom-panel">
                  <table className="order-management-table">

                  <thead>
                    <tr>
                      <th>Order ID</th>
                      <th>Customer</th>
                      <th>Product</th>
                      <th>Qty</th>
                      <th>Order Date</th>
                      <th>Order Time</th>
                      <th>Status</th>
                      <th>Delivery</th>
                    </tr>
                  </thead>


                  <tbody>
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={10} style={{ textAlign: "center" }}>
                          No orders found.
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.slice(
                        (currentOrderPage - 1) * orderRowsPerPage,
                        currentOrderPage * orderRowsPerPage
                      ).map((order) => (
                        <tr key={order.id}>
                          <td>{order.Order_ID || order.id}</td>
                          <td>{order.Customer_Name || "-"}</td>

                          <td>
                            {(order.items || [])
                              .map((item) => item.Product_Name || item.Product_Code)
                              .join(", ") || "-"}
                          </td>

                          <td>
                            {(order.items || []).reduce(
                              (total, item) => total + Number(item.Quantity || 0),
                              0
                            )}
                          </td>

                          <td>{order.Order_Date || "-"}</td>
                          <td>{order.Order_Time || "-"}</td>

                          <td>
                            <span className="status yellow">
                              {order.Order_Status || "New Order"}
                            </span>
                          </td>

                          <td>{order.Delivery_Status || "-"}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                    </table>

                    <div className="dashboard-pagination">
                      <span>
                        Showing {filteredOrders.length === 0
                          ? 0
                          : (currentOrderPage - 1) * orderRowsPerPage + 1}
                        {" - "}
                        {Math.min(
                          currentOrderPage * orderRowsPerPage,
                          filteredOrders.length
                        )}
                        {" of "}
                        {filteredOrders.length} orders
                      </span>

                      <div className="dashboard-pagination-buttons">
                        <button
                          disabled={currentOrderPage === 1}
                          onClick={() => setOrderPage(currentOrderPage - 1)}
                        >
                          {"<"}
                        </button>

                        <span>
                          {currentOrderPage} / {totalOrderPages}
                        </span>

                        <button
                          disabled={currentOrderPage >= totalOrderPages}
                          onClick={() => setOrderPage(currentOrderPage + 1)}
                        >
                          {">"}
                        </button>
                      </div>
                    </div>

                    </div>

                    </div>
                    </>
                    )}


        {/* =========================
            Stock Prediction
        ========================== */}

        {activePage === "inventory" && (
          <>
            <div className="topbar">
              <div>
                <h1>Stock Prediction</h1>
              </div>

              <div className="admin-profile">
                {renderReportButton()}
                <div className="profile-circle">
                  A
                </div>

                <div>
                  <strong>Admin</strong>
                  <p>admin001</p>
                </div>
              </div>
            </div>


            {/* INVENTORY SUMMARY */}

            <div className="inventory-summary-grid">

              {/* AI STOCK PREDICTION */}
              <div
                className={`inventory-summary-card clickable-card ${
                  activeInventoryCard === "prediction" ? "selected-card" : ""
                }`}
                onClick={() => {
                  setActiveInventoryCard("prediction");
                  setInventoryPage(1);
                }}
              >
                <div className="inventory-card-heading">
                  <p>AI Stock Prediction</p>
                  <div className="inventory-card-icon">
                    <svg width="22" height="22" viewBox="0 0 24 24"
                      fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M3 3v18h18M6 15l5-5 4 4 6-8"/>
                    </svg>
                  </div>
                </div>
                <h2>Next Month</h2>
                <span className="normal">
                  View stock recommendations
                </span>
              </div>

              {/* TOTAL PRODUCTS */}
              <div
                className={`inventory-summary-card clickable-card ${
                  activeInventoryCard === "total" ? "selected-card" : ""
                }`}
                onClick={() => {
                  setActiveInventoryCard("total");
                  setInventoryPage(1);
                  setInventoryStatusFilter("All");
                }}
              >
                <div className="inventory-card-heading">
                  <p>Total Products</p>
                  <div className="inventory-card-icon">
                    <svg width="22" height="22" viewBox="0 0 24 24"
                      fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M3 7l9-5 9 5v10l-9 5-9-5z"/>
                      <path d="M3 7l9 5 9-5M12 12v10"/>
                    </svg>
                  </div>
                </div>
                <h2>{inventoryData.length}</h2>
                <span className="normal">
                  Active products
                </span>
              </div>

              {/* STOCK AVAILABLE */}
              <div
                className={`inventory-summary-card clickable-card ${
                  activeInventoryCard === "available" ? "selected-card" : ""
                }`}
                onClick={() => {
                  setActiveInventoryCard("available");
                  setInventoryPage(1);
                  setInventoryStatusFilter("All");
                }}
              >
                <div className="inventory-card-heading">
                  <p>Stock Available</p>
                  <div className="inventory-card-icon stock-icon">
                    <svg width="22" height="22" viewBox="0 0 24 24"
                      fill="none" stroke="currentColor" strokeWidth="1.8">
                      <rect x="3" y="3" width="18" height="18" rx="4"/>
                      <path d="M7 12l3 3 7-7"/>
                    </svg>
                  </div>
                </div>
                <h2>
                  {inventoryData.reduce(
                    (total, item) =>
                      total + Number(item.Available_Stock || 0),
                    0
                  )}
                </h2>
                <span className="normal">
                  Total available units
                </span>
              </div>

              {/* LOW & CRITICAL STOCK */}
              <div
                className={`inventory-summary-card clickable-card ${
                  activeInventoryCard === "attention" ? "selected-card" : ""
                }`}
                onClick={() => {
                  setActiveInventoryCard("attention");
                  setInventoryPage(1);
                  setInventoryStatusFilter("All");
                }}
              >
                <div className="inventory-card-heading">
                  <p>Low & Critical Stock</p>
                  <div className="inventory-card-icon warning-icon">
                    <svg width="22" height="22" viewBox="0 0 24 24"
                      fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M12 3L2 21h20L12 3z"/>
                      <path d="M12 9v5M12 17v1"/>
                    </svg>
                  </div>
                </div>

                <h2>
                  {inventoryData.filter((item) => {
                    const available = Number(item.Available_Stock || 0);
                    const safety = Number(item.Safety_Stock || 0);
                    const reorder = Number(item.Reorder_Level || 0);

                    return available <= Math.max(0, safety, reorder);
                  }).length}
                </h2>

                <span className="warning">
                  Needs Restocking
                </span>
              </div>

            </div>


            <div className="inventory-scroll-content">

            {activeInventoryCard === "prediction" && (
  <>
                    <div className="dashboard-grid">

                      {/* PREDICTION GRAPH */}
                      <div className="panel">
                        <div className="stock-prediction-header">
                          <h3>AI Stock Prediction – Next Month</h3>

                          <button
                            type="button"
                            className="all-prediction-btn"
                            onClick={() => {
                              setShowAllStockPredictions(!showAllStockPredictions);
                              setInventoryPage(1);
                            }}
                          >
                            {showAllStockPredictions ? "Hide Products" : "All Products"}

                            <svg
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path
                                d={showAllStockPredictions
                                  ? "M6 15l6-6 6 6"
                                  : "M6 9l6 6 6-6"}
                              />
                            </svg>
                          </button>
                        </div>

                        <p className="inventory-subtitle">

                        </p>

                        {forecastLoading ? (
                          <p>Loading stock predictions...</p>
                        ) : stockPredictions.length === 0 ? (
                          <p>No stock prediction data available.</p>
                        ) : (
                          <div style={{ width: "100%", height: 280 }}>
                            <ResponsiveContainer width="100%" height="100%">
                              <BarChart
                                data={stockPredictions.slice(0, 5)}
                                margin={{ top: 15, right: 10, left: 0, bottom: 5 }}
                              >
                                <CartesianGrid
                                  strokeDasharray="3 3"
                                  vertical={false}
                                />

                                <XAxis
                                  dataKey="Product_Code"
                                  tick={{ fontSize: 10 }}
                                />

                                 <YAxis tick={{ fontSize: 12 }} />

                                <Tooltip />

                                <Legend
                                  verticalAlign="bottom"
                                  iconType="circle"
                                  wrapperStyle={{
                                    fontSize: "12px",
                                    paddingTop: "15px"
                                  }}
                                />

                                <Bar
                                  dataKey="Available_Stock"
                                  name="Available Stock"
                                  fill="#91677C"
                                  radius={[4, 4, 0, 0]}
                                />

                                <Bar
                                  dataKey="Predicted_Demand"
                                  name="Predicted Demand"
                                  fill="#5B3045"
                                  radius={[4, 4, 0, 0]}
                                />
                              </BarChart>
                            </ResponsiveContainer>
                          </div>
                        )}
                      </div>

                      {/* AI STOCK ALERTS */}
                      <div className="panel">
                        <div className="ai-alert-panel-heading">
                          <h3>AI Stock Alerts</h3>
                        </div>

                        <p className="inventory-subtitle">
                        </p>

                        {forecastLoading ? (
                          <p>Loading alerts...</p>
                        ) : stockPredictions.length === 0 ? (
                          <p>No prediction data available.</p>
                        ) : stockReplenishmentAlerts.length === 0 ? (
                          <div className="alert success-alert">
                            <strong>Sufficient Stock</strong>
                            <p>No replenishment required.</p>
                          </div>
                        ) : (
                          stockReplenishmentAlerts.slice(0, 3).map((item) => (
                            <div
                              className="ai-stock-alert-card"
                              key={item.Product_Code}
                            >
                              <div className="ai-stock-alert-heading">
                                <strong>{item.Product_Name}</strong>
                              </div>

                              <div className="ai-stock-alert-details">
                                <div>
                                  <span>Available Stock</span>
                                  <strong>{item.Available_Stock} units</strong>
                                </div>

                                <div>
                                  <span>Predicted Demand</span>
                                  <strong>{item.Predicted_Demand} units</strong>
                                </div>

                                <div className="ai-restock-value">
                                  <span>Restock</span>
                                  <strong>+{item.Restock} units</strong>
                                                               </div>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                    </div>
                  </>
                )}

                {activeInventoryCard === "prediction" && showAllStockPredictions && (
                  <div
                    className="panel bottom-panel"
                    id="stock-replenishment-list"
                  >

                    <h3>Recommended Stock Replenishment</h3>

                    <p className="inventory-subtitle">
                    </p>

                    <table>
                      <thead>
                        <tr>
                          <th>Product ID</th>
                          <th>Product Name</th>
                          <th>Available Stock</th>
                          <th>Predicted Demand</th>
                          <th>Safety Stock</th>
                          <th>Recommended Restock</th>
                          <th>Status</th>
                        </tr>
                      </thead>

                      <tbody>
                        {forecastLoading ? (
                          <tr>
                            <td colSpan={7} style={{ textAlign: "center" }}>
                              Loading stock predictions...
                            </td>
                          </tr>
                        ) : stockPredictions.length === 0 ? (
                          <tr>
                            <td colSpan={7} style={{ textAlign: "center" }}>
                              No stock prediction data available.
                            </td>
                          </tr>
                        ) : (
                          stockPredictions
                            .slice(
                              (inventoryPage - 1) * inventoryRowsPerPage,
                              inventoryPage * inventoryRowsPerPage
                            )
                            .map((item) => (
                              <tr key={item.Product_Code}>
                                <td>{item.Product_Code}</td>
                                <td>{item.Product_Name}</td>
                                <td>{item.Available_Stock}</td>
                                <td>{item.Predicted_Demand}</td>
                                <td>{item.Safety_Stock}</td>

                                <td>
                                  {item.Restock > 0
                                    ? `+${item.Restock} units`
                                    : "0 units"}
                                </td>

                                <td>
                                  <span
                                    className={`status ${
                                      item.Restock > 0 ? "yellow" : "green"
                                    }`}
                                  >
                                    {item.Restock > 0
                                      ? "Restock Required"
                                      : "Sufficient Stock"}
                                  </span>
                                </td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>

                    {/* PREDICTION PAGINATION */}

                    <div className="dashboard-pagination">

                      <span>
                        Showing{" "}
                        {stockPredictions.length === 0
                          ? 0
                          : (inventoryPage - 1) * inventoryRowsPerPage + 1}
                        {" - "}
                        {Math.min(
                          inventoryPage * inventoryRowsPerPage,
                          stockPredictions.length
                        )}
                        {" of "}
                        {stockPredictions.length} products
                      </span>

                      <div className="dashboard-pagination-buttons">

                        <button
                          disabled={inventoryPage === 1}
                          onClick={() => setInventoryPage(inventoryPage - 1)}
                        >
                          {"<"}
                        </button>

                        <span>
                          {inventoryPage} /{" "}
                          {Math.max(
                            1,
                            Math.ceil(
                              stockPredictions.length / inventoryRowsPerPage
                            )
                          )}
                        </span>

                        <button
                          disabled={
                            inventoryPage >=
                            Math.ceil(
                              stockPredictions.length / inventoryRowsPerPage
                            )
                          }
                          onClick={() => setInventoryPage(inventoryPage + 1)}
                        >
                          {">"}
                        </button>

                      </div>
                    </div>

                  </div>
                )}

                {/* INVENTORY TABLE */}

                <div
                  className="product-inventory-layout"
                  style={{
                    display: activeInventoryCard === "prediction"
                      ? "none"
                      : "block"
                  }}
                >

              <div className="inventory-filters">
                <input
                  type="text"
                  placeholder="Search Product Code or Product Name..."
                  value={inventorySearch}
                  onChange={(e) => setInventorySearch(e.target.value)}
                />

                <select
                  value={inventoryStatusFilter}
                  onChange={(e) => setInventoryStatusFilter(e.target.value)}
                >
                  <option value="All">All Stock Status</option>

                  {activeInventoryCard !== "attention" && (
                    <option value="In Stock">In Stock</option>
                  )}

                  <option value="Low Stock">Low Stock</option>
                  <option value="Critical">Critical Stock</option>

                  {activeInventoryCard !== "available" && (
                    <option value="Out of Stock">Out of Stock</option>
                  )}
                </select>
                  
                  <button
                    className="add-product-btn"
                    onClick={() => setShowAddProduct(true)}
                  >
                    + Add Product
                  </button>

              </div>


              <div className="panel bottom-panel product-inventory-table">

                <table>

                  <thead>
                    <tr>
                      <th>Product ID</th>
                      <th>Product</th>
                      <th>Current Stock</th>
                      <th>Reserved</th>
                      <th>Available</th>
                      <th>Minimum Stock</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  
                  <tbody>
                    {selectedInventoryProducts.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ textAlign: "center" }}>
                          No products found.
                        </td>
                      </tr>
                    ) : (
                      selectedInventoryProducts.slice(
                        (currentInventoryPage - 1) * inventoryRowsPerPage,
                        currentInventoryPage * inventoryRowsPerPage
                      ).map((item) => {
                        const available = Number(item.Available_Stock || 0);
                        const safety = Number(item.Safety_Stock || 0);
                        const reorder = Number(item.Reorder_Level || 0);

                        let status = "In Stock";
                        let statusClass = "green";

                        if (available <= 0) {
                          status = "Out of Stock";
                          statusClass = "red";
                        } else if (available <= safety) {
                          status = "Critical";
                          statusClass = "red";
                        } else if (available <= reorder) {
                          status = "Low Stock";
                          statusClass = "yellow";
                        }

                        return (
                          <tr key={item.id}>
                            <td>{item.Product_Code || item.id}</td>
                            <td>{item.Product_Name || "-"}</td>
                            <td>{Number(item.Current_Stock || 0)}</td>
                            <td>{Number(item.Reserved_Stock || 0)}</td>
                            <td>{available}</td>
                            <td>{reorder}</td>

                            <td>
                              <span className={`status ${statusClass}`}>
                                {status}
                              </span>
                            </td>
                            <td>
                              <button
                                className="table-action-btn"
                                onClick={() => {
                                  setEditStock(false);
                                  setViewProductId(item.id);
                                }}
                              >
                                View
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>

                </table>

                <div className="dashboard-pagination">
                  <span>
                    Showing {selectedInventoryProducts.length === 0
                      ? 0
                      : (currentInventoryPage - 1) * inventoryRowsPerPage + 1}
                    {" - "}
                    {Math.min(
                      currentInventoryPage * inventoryRowsPerPage,
                      selectedInventoryProducts.length
                    )}
                    {" of "}
                    {selectedInventoryProducts.length} products
                  </span>

                  <div className="dashboard-pagination-buttons">
                    <button
                      disabled={currentInventoryPage === 1}
                      onClick={() => setInventoryPage(currentInventoryPage - 1)}
                    >
                      {"<"}
                    </button>

                    <span>
                      {currentInventoryPage} / {totalInventoryPages}
                    </span>

                    <button
                      disabled={currentInventoryPage >= totalInventoryPages}
                      onClick={() => setInventoryPage(currentInventoryPage + 1)}
                    >
                      {">"}
                    </button>
                  </div>
                </div>

              </div>

            </div>

          </div>
          </>
        )}     
        {activePage === "inventory" && showAddProduct && (
  <div className="product-detail-overlay">
    <div className="product-detail-modal">

      <header>
        <h3>Add New Product</h3>

        <button
          disabled={productSaving}
          onClick={() => setShowAddProduct(false)}
        >
          ×
        </button>
      </header>

      <div className="add-product-form">

        {[
          ["Product_Code", "Product ID", "text"],
          ["Product_Name", "Product Name", "text"],
          ["Current_Stock", "Initial Stock", "number"],
          ["Reorder_Level", "Minimum Stock", "number"],
          ["Safety_Stock", "Safety Stock", "number"],
        ].map(([field, label, type]) => (
          <div className="add-product-field" key={field}>
            <label>{label}</label>

            <input
              type={type}
              min={type === "number" ? 0 : undefined}
              step={type === "number" ? 1 : undefined}
              value={newProduct[field]}
              placeholder={`Enter ${label}`}
              disabled={productSaving}
              onChange={(e) =>
                setNewProduct((prev) => ({
                  ...prev,
                  [field]: e.target.value,
                }))
              }
            />
          </div>
        ))}

      </div>

      <footer>
        <button
          className="product-delete-btn"
          disabled={productSaving}
          onClick={() => setShowAddProduct(false)}
        >
          Cancel
        </button>

        <button
          className="product-edit-btn"
          disabled={productSaving}
          onClick={addProduct}
        >
          {productSaving ? "Saving..." : "Add Product"}
        </button>
      </footer>

    </div>
  </div>
)}

        {activePage === "inventory" && viewedProduct && (
          <div className="product-detail-overlay">
            <div className="product-detail-modal">

              <header>
                <h3>Product Details</h3>
                <button
                  disabled={stockSaving}
                  onClick={() => {
                    setEditStock(false);
                    setViewProductId(null);
                  }}
                >
                  ×
                </button>
              </header>

              <h2>{viewedProduct.Product_Name}</h2>
              <p>Product ID: {viewedProduct.Product_Code}</p>

              <div className="product-detail-grid">

                <div>
                  <small>Current Stock</small>
                  <strong>{viewedProduct.Current_Stock} units</strong>
                </div>

                <div>
                  <small>Reserved Stock</small>
                  <strong>{viewedProduct.Reserved_Stock} units</strong>
                </div>

                <div>
                  <small>Available Stock</small>
                  <strong>{viewedProduct.Available_Stock} units</strong>
                </div>

                <div>
                  <small>Minimum Stock</small>
                  <strong>{viewedProduct.Reorder_Level} units</strong>
                </div>

              </div>

              {editStock && (
                <div className="edit-stock-section">
                  <label>New Current Stock</label>

                  <input
                    type="number"
                    min={viewedProduct.Reserved_Stock || 0}
                    step="1"
                    value={stockInput}
                    onChange={(e) => setStockInput(e.target.value)}
                  />

                  <p>
                    New Available Stock:{" "}
                    {Number(stockInput) -
                      Number(viewedProduct.Reserved_Stock || 0)} units
                  </p>

                  <div className="edit-stock-actions">
                    <button
                      className="product-delete-btn"
                      disabled={stockSaving}
                      onClick={() => setEditStock(false)}
                    >
                      Cancel
                    </button>

                    <button
                      className="product-edit-btn"
                      onClick={saveStock}
                      disabled={stockSaving}
                    >
                      {stockSaving ? "Saving..." : "Save Stock"}
                    </button>
                  </div>
                </div>
              )}

              <p className="product-last-updated">
                Last Updated:{" "}
                {viewedProduct.Last_Updated
                  ? new Date(
                      viewedProduct.Last_Updated.toDate
                        ? viewedProduct.Last_Updated.toDate()
                        : viewedProduct.Last_Updated
                    ).toLocaleString("en-GB")
                  : "-"}
              </p>

              <footer>
                <button
                  className="product-delete-btn"
                  onClick={deleteProduct}
                  disabled={stockSaving || editStock}
                >
                  Delete Product
                </button>

                <button
                  className="product-edit-btn"
                  onClick={() => {
                    setStockInput(String(viewedProduct.Current_Stock || 0));
                    setEditStock(true);
                  }}
                >
                  Edit Stock
                </button>
              </footer>

            </div>
          </div>
        )}

        {/* =========================
            OPERATIONAL RISK
        ========================== */}

        {activePage === "risk" && (
        <>
            <div className="topbar">
            <div>
                <h1>Operational Risk</h1>
            </div>

            <div className="admin-profile">
              {renderReportButton()}
                <div className="profile-circle">
                A
                </div>

                <div>
                <strong>Admin</strong>
                <p>admin001</p>
                </div>
            </div>
            </div>


           {/* RISK INTELLIGENCE MAP */}

          <div className="risk-intelligence-layout" id="risk-overview">

            <div className="panel risk-map-panel">

              <div className="risk-map-header">
                <h3>Risk Intelligence Map</h3>
                <button
                  className="forecast-details-btn"
                  onClick={() => {
                    if (showRiskDetails) {
                      setShowRiskDetails(false);

                      document.getElementById("risk-overview")
                        ?.scrollIntoView({
                          behavior: "smooth",
                          block: "start",
                        });
                    } else {
                      setRiskPage(1);
                      setShowRiskDetails(true);
                    }
                  }}
                >
                  {showRiskDetails ? "Hide Details" : "Details"}
                </button>
              </div>

              <svg
                className="risk-network-svg"
                viewBox="0 0 700 340"
              >

                {[
                  {
                    name: "Order Cancellation",
                    x: 135,
                    y: 65,
                    color: "#C94B65",
                  },
                  {
                    name: "Stock Shortage",
                    x: 565,
                    y: 65,
                    color: "#C94B65",
                  },
                  {
                    name: "Delivery Delay",
                    x: 135,
                    y: 245,
                    color: "#D9A64D",
                  },
                  {
                    name: "Returns",
                    x: 565,
                    y: 245,
                    color: "#D9A64D",
                  },
                ].map((category) => {

                  const count = operationalRisks.filter(
                    (risk) => risk.Risk_Type === category.name
                  ).length;

                  const color = count > 0
                    ? category.color
                    : "#B9A6B0";

                  return (
                    <g
                      key={category.name}
                      className="risk-network-node"
                    >

                      <title>
                        {category.name}: {count} alerts
                      </title>

                      <line
                        x1="350"
                        y1="155"
                        x2={category.x}
                        y2={category.y}
                        stroke={color}
                        strokeWidth={
                          count > 0
                            ? Math.min(9, 2 + count * 0.6)
                            : 1.5
                        }
                        strokeDasharray={
                          count > 0 ? undefined : "6 6"
                        }
                        opacity="0.7"
                      />

                      <circle
                        cx={category.x}
                        cy={category.y}
                        r="50"
                        fill={color}
                        opacity="0.12"
                      />

                      <circle
                        cx={category.x}
                        cy={category.y}
                        r="41"
                        fill={count > 0 ? color : "#F4EDF1"}
                        stroke={color}
                        strokeWidth="1.5"
                      />

                      <text
                        x={category.x}
                        y={category.y + 8}
                        textAnchor="middle"
                        fontSize="27"
                        fontWeight="700"
                        fill={count > 0 ? "#FFFFFF" : "#88727F"}
                      >
                        {count}
                      </text>

                      <text
                        x={category.x}
                        y={category.y + 68}
                        textAnchor="middle"
                        fontSize="14"
                        fontWeight="600"
                        fill="#39212E"
                      >
                        {category.name}
                      </text>

                    </g>
                  );
                })}

                <circle
                  cx="350"
                  cy="155"
                  r="79"
                  fill="#F3E7ED"
                />

                <circle
                  cx="350"
                  cy="155"
                  r="67"
                  fill="#5B3045"
                />

                <text
                  x="350"
                  y="153"
                  textAnchor="middle"
                  fontSize="38"
                  fontWeight="700"
                  fill="#FFFFFF"
                >
                  {operationalRisks.length}
                </text>

                <text
                  x="350"
                  y="178"
                  textAnchor="middle"
                  fontSize="13"
                  fill="#E6CEDB"
                >
                  Risk Incidents
                </text>

              </svg>

              <div className="risk-map-legend">

                {[
                  { level: "High", color: "#C94B65" },
                  { level: "Medium", color: "#D9A64D" },
                  { level: "Low", color: "#37956A" },
                ].map((item) => (

                  <div
                    className="risk-map-legend-item"
                    key={item.level}
                  >

                    <span
                      className="risk-map-dot"
                      style={{ background: item.color }}
                    />

                    <span>{item.level} Risk</span>

                    <strong>
                      {operationalRisks.filter(
                        (risk) => risk.Risk_Level === item.level
                      ).length}
                    </strong>

                  </div>

                ))}

              </div>

            </div>

            <div className="panel risk-recent-panel">

            <h3>Recent Risk Alerts</h3>

            {[...operationalRisks]
              .sort((a, b) =>
                (Date.parse(b.Date_Detected) || 0) -
                (Date.parse(a.Date_Detected) || 0)
              )
              .slice(0, 3)
              .map((risk, index) => (

                <div
                  className="anomaly-recent-row"
                  key={`${risk.Order_ID}-${risk.Risk_Type}-${index}`}
                >

                  <span
                    className="anomaly-recent-icon"
                    style={{
                      background: risk.Risk_Level === "High"
                        ? "#FBE7EB"
                        : "#FFF3D5",
                      color: risk.Risk_Level === "High"
                        ? "#C94B65"
                        : "#B38B32",
                    }}
                  >
                    !
                  </span>

                  <div className="anomaly-recent-info">
                    <strong>{risk.Risk_Type}</strong>
                    <span>
                      {risk.Order_ID} — {risk.Customer_Name}
                    </span>
                  </div>

                  <strong style={{
                    color: risk.Risk_Level === "High"
                      ? "#C94B65"
                      : "#B38B32",
                    fontSize: "13px",
                  }}>
                    {risk.Risk_Level} Risk
                  </strong>

                </div>

              ))}

            {operationalRisks.length === 0 && (
              <p>No active risk alerts.</p>
            )}

          </div>

          </div>


            {/* RISK TABLE */}

            {showRiskDetails && (
            <div className="panel" id="risk-details-table">

            <div className="risk-page-header">

                <div>
                <h3>Risk Monitoring</h3>

                <p className="risk-subtitle">
                </p>
                </div>

            </div>


            <div className="risk-filters">

            <input
              type="text"
              placeholder="Search Risk ID, Order ID or Customer..."
              value={riskSearch}
              onChange={(e) => setRiskSearch(e.target.value)}
            />

            <select
              value={riskTypeFilter}
              onChange={(e) => setRiskTypeFilter(e.target.value)}
            >
              <option value="All">All Risk Types</option>
              <option value="Order Cancellation">Order Cancellation</option>
              <option value="Delivery Delay">Delivery Delay</option>
              <option value="Stock Shortage">Stock Shortage</option>
              <option value="Returns">Returns</option>
            </select>

            <select
              value={riskLevelFilter}
              onChange={(e) => setRiskLevelFilter(e.target.value)}
            >
              <option value="All">All Risk Levels</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>

          </div>


            <div className="bottom-panel">

                <table>

                <thead>
                    <tr>
                    <th>Risk ID</th>
                    <th>Order ID</th>
                    <th>Customer</th>
                    <th>Risk Type</th>
                    <th>Risk Level</th>
                    <th>Date Detected</th>
                    <th>Status</th>
                    <th>Action</th>
                    </tr>
                </thead>


                
                <tbody>
                  {filteredRiskRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} style={{ textAlign: "center" }}>
                        No operational risks detected.
                      </td>
                    </tr>
                  ) : (
                    filteredRiskRows
                      .slice(
                        (currentRiskPage - 1) * riskRowsPerPage,
                        currentRiskPage * riskRowsPerPage
                      )
                      .map((risk, index) => (
                        <tr key={`${risk.Order_ID}-${risk.Risk_Type}`}>
                          <td>{risk.displayId}</td>

                          <td>{risk.Order_ID || "-"}</td>

                          <td>{risk.Customer_Name || "-"}</td>

                          <td>{risk.Risk_Type}</td>

                          <td>
                            <span
                              className={`status ${
                                risk.Risk_Level === "High"
                                  ? "red"
                                  : risk.Risk_Level === "Medium"
                                  ? "yellow"
                                  : "green"
                              }`}
                            >
                              {risk.Risk_Level}
                            </span>
                          </td>

                          <td>
                            {risk.Date_Detected
                              ? new Date(risk.Date_Detected).toLocaleString("en-GB")
                              : "-"}
                          </td>

                          <td>
                            <span className="status red">
                              {risk.Status || "Active"}
                            </span>
                          </td>

                          <td>
                            <button className="table-action-btn">
                              View
                            </button>
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>


                 </table>

                 <div className="dashboard-pagination">

                  <span>
                    Showing {filteredRiskRows.length === 0
                      ? 0
                      : (currentRiskPage - 1) * riskRowsPerPage + 1}
                    {" - "}
                    {Math.min(
                      currentRiskPage * riskRowsPerPage,
                      filteredRiskRows.length
                    )}
                    {" of "}
                    {filteredRiskRows.length} risks
                  </span>

                  <div className="dashboard-pagination-buttons">

                    <button
                      disabled={currentRiskPage === 1}
                      onClick={() => setRiskPage(currentRiskPage - 1)}
                    >
                      {"<"}
                    </button>

                    <span>{currentRiskPage} / {totalRiskPages}</span>

                    <button
                      disabled={currentRiskPage >= totalRiskPages}
                      onClick={() => setRiskPage(currentRiskPage + 1)}
                    >
                      {">"}
                    </button>

                  </div>

                </div>

                </div>

                </div>
                )}

                </>
                )}

          {/* =========================
              DEMAND FORECASTING
          ========================== */}

        {activePage === "forecast" && (
        <>
            <div className="topbar">
            <div>
                <h1>Demand Forecasting</h1>
            </div>

            <div className="admin-profile">
              {renderReportButton()}
              <div className="profile-circle">A</div>

              <div>
                <strong>Admin</strong>
                <p>admin001</p>
                </div>
            </div>
            </div>


            {/* FORECAST SUMMARY */}

            <div className="forecast-filter-bar">
              <div className="forecast-filter-item">
                <span>Forecast Period</span>

                <select
                  value={forecastMonths}
                  onChange={(e) =>
                    setForecastMonths(Number(e.target.value))
                  }
                  className="forecast-period-select"
                >
                  <option value={1}>1 Month</option>
                  <option value={3}>3 Months</option>
                  <option value={6}>6 Months</option>
                  <option value={12}>12 Months</option>
                </select>
              </div>

              <span className="forecast-date-range">
                {forecastLoading
                  ? "Loading..."
                  : forecastStart && forecastEnd
                  ? `${forecastStart} - ${forecastEnd}`
                  : ""}
              </span>
            </div>

            {/* FORECAST CHART + INSIGHTS */}

            <div className="forecast-layout-grid" id="forecast-overview">

              
              <div className="panel">
                <div className="forecast-chart-header">
                  <h3>Predicted Demand Trend</h3>

                  <select
                    className="forecast-product-select"
                    value={selectedForecastProduct}
                    onChange={(e) => setSelectedForecastProduct(e.target.value)}
                  >
                    <option value="all">All Products</option>

                    {[...new Set(forecastData.map((item) => item.Product_Code))]
                      .sort()
                      .map((code) => (
                        <option key={code} value={code}>
                          {code}
                        </option>
                      ))}
                  </select>
                </div>

                
                <div className="forecast-chart-new">
                  {forecastData.length > 0 ? (
                    <ResponsiveContainer width="100%" height={300}>
                      <ScatterChart margin={{ top: 20, right: 20, bottom: 15, left: 0 }}>
                        <CartesianGrid stroke="#f3dbe7" strokeDasharray="3 3" />

                        <XAxis
                          type="number"
                          dataKey="jitteredMonthIndex"
                          domain={[-0.5, monthlyForecast.length - 0.5]}
                          ticks={monthlyForecast.map((_, i) => i)}
                          tickFormatter={(value) => {
                            const item = monthlyForecast[value];
                            if (!item) return "";
                            return new Date(`${item.date}T00:00:00`)
                              .toLocaleDateString("en-US", {
                                month: "short",
                                year: "numeric",
                              });
                          }}
                          tick={{ fontSize: 10 }}
                          interval={0}
                          angle={-35}
                          textAnchor="end"
                          height={65}
                          allowDecimals={false}
                        />

                        <YAxis
                          type="number"
                          dataKey="quantity"
                          domain={[0, 100]}
                          ticks={[0, 25, 50, 75, 100]}
                          tick={{ fontSize: 11 }}
                        />

                        <Tooltip
                          cursor={{ strokeDasharray: "3 3" }}
                          content={({ active, payload }) => {
                            if (!active || !payload?.length) return null;

                            const item = payload[0].payload;

                            return (
                              <div style={{
                                background: "#fff",
                                padding: "10px 14px",
                                border: "1px solid #f4c6dc",
                                borderRadius: 8,
                                fontSize: 12,
                              }}>
                                <strong>{item.product}</strong>
                                <div>{item.month}</div>
                                <div>{item.quantity.toFixed(2)} units</div>
                              </div>
                            );
                          }}
                        />

                        <Scatter
                          name="Predicted Demand"
                          data={forecastData
                            .filter(
                              (item) =>
                                selectedForecastProduct === "all" ||
                                item.Product_Code === selectedForecastProduct
                            )
                            .map((item) => {
                              const index = monthlyForecast.findIndex(
                                (month) => month.date === item.Date
                              );

                             const productHash = String(item.Product_Code)
                              .split("")
                              .reduce(
                                (hash, char) =>
                                  (Math.imul(31, hash) + char.charCodeAt(0)) >>> 0,
                                0
                              );

                            const jitter = selectedForecastProduct === "all"
                              ? ((productHash % 1000) / 999 - 0.5) * 0.65
                              : 0;

                            return {
                              monthIndex: index,
                              jitteredMonthIndex: index + jitter,
                              month: item.Month,
                              product: item.Product_Code,
                              quantity: Number(item.Predicted_Quantity) || 0,
                            };
                            })
                            .filter((item) => item.monthIndex >= 0)}
                              fill="#5B3045"
                              fillOpacity={0.95}
                              stroke="#39212E"
                              strokeWidth={0.7}
                              line={false}
                            />

                      </ScatterChart>
                    </ResponsiveContainer>
                  ) : (
                    <p>{forecastLoading ? "Loading..." : "No forecast data available."}</p>
                  )}
                </div>

              </div>


             <div className="demand-summary-panel">

              <div className="demand-status-header">
                <h3>Demand Status</h3>

                <button
                  className="forecast-details-btn"
                  onClick={() => {
                    if (showForecastDetails) {
                      setShowForecastDetails(false);

                      document.getElementById("forecast-overview")?.scrollIntoView({
                        behavior: "smooth",
                        block: "start",
                      });
                    } else {
                      setShowForecastDetails(true);
                      setForecastPage(1);
                    }
                  }}
                >
                  {showForecastDetails ? "Hide Details" : "Details"}
                </button>
              </div>

            <div className="demand-donut-section">
              <div className="demand-donut"
                style={{
                  background: forecastSummary.length > 0
                    ? `conic-gradient(
                        #C94B65 0% ${highDemandCount / forecastSummary.length * 100}%,
                        #E0AD49 ${highDemandCount / forecastSummary.length * 100}% ${(highDemandCount + mediumDemandCount) / forecastSummary.length * 100}%,
                        #91677C ${(highDemandCount + mediumDemandCount) / forecastSummary.length * 100}% 100%
                      )`
                    : "#EDE3E9"
                }}
              >
                <div className="demand-donut-center">
                  <h2>{forecastSummary.length}</h2>
                  <span>Total Products</span>
                </div>
              </div>
            </div>

            <div className="demand-status-section">
  
              <div className="demand-status-row">
                <span className="demand-dot high"></span>
                <strong>High Demand</strong>
                <span className="demand-count">
                  {highDemandCount} products
                </span>
                <small>≥ 100 units</small>
              </div>

              <div className="demand-status-row">
                <span className="demand-dot medium"></span>
                <strong>Medium Demand</strong>
                <span className="demand-count">
                  {mediumDemandCount} products
                </span>
                <small>50 - 99 units</small>
              </div>

              <div className="demand-status-row">
                <span className="demand-dot low"></span>
                <strong>Low Demand</strong>
                <span className="demand-count">
                  {lowDemandCount} products
                </span>
                <small>Below 50 units</small>
              </div>

            </div>
          </div>
        </div>

            {/* FORECAST TABLE */}

            {showForecastDetails && (
            <div className="panel" id="forecast-details-table">

              <div className="forecast-page-header">
                <h3>Product Demand Forecast</h3>

                <select
                  className="forecast-period-select"
                  value={forecastDemandFilter}
                  onChange={(e) => {
                    setForecastDemandFilter(e.target.value);
                    setForecastPage(1);
                  }}
                >
                  <option value="All">All Demand</option>
                  <option value="High">High Demand</option>
                  <option value="Medium">Medium Demand</option>
                  <option value="Low">Low Demand</option>
                </select>
              </div>


              <div className="bottom-panel">

                <table>

                  <thead>
                    <tr>
                      <th>Product Code</th>
                      <th>Predicted Demand</th>
                      <th>Demand Level</th>
                      <th>Forecast Period</th>
                    </tr>
                  </thead>

                  <tbody>

                    {forecastLoading ? (

                      <tr>
                        <td colSpan="4">
                          Loading forecast data...
                        </td>
                      </tr>

                    ) : topProducts.length === 0 ? (

                      <tr>
                        <td colSpan="4">
                          No forecast data available.
                        </td>
                      </tr>

                    ) : (

                      topProducts.slice(
                        (currentForecastPage - 1) * forecastRowsPerPage,
                        currentForecastPage * forecastRowsPerPage
                      ).map((item) => {

                        const level = getDemandCategory(
                          item.Predicted_Quantity
                        );

                        let statusClass = "yellow";

                        if (level === "High") {
                          statusClass = "red";
                        }

                        if (level === "Low") {
                          statusClass = "green";
                        }

                        return (
                          <tr key={item.Product_Code}>

                            <td>
                              {item.Product_Code}
                            </td>

                            <td>
                              {Math.round(
                                item.Predicted_Quantity
                              ).toLocaleString()} units
                            </td>

                            <td>
                              <span
                                className={`status ${statusClass}`}
                              >
                                {level}
                              </span>
                            </td>

                            <td>
                            {forecastStart && forecastEnd
                              ? `${formatForecastDate(forecastStart)} - ${formatForecastDate(forecastEnd)}`
                              : "-"}
                          </td>

                          </tr>
                        );
                      })

                    )}

                  </tbody>

                </table>

                <div className="dashboard-pagination">
                  <span>
                    Showing {topProducts.length === 0
                      ? 0
                      : (currentForecastPage - 1) * forecastRowsPerPage + 1}
                    {" - "}
                    {Math.min(
                      currentForecastPage * forecastRowsPerPage,
                      topProducts.length
                    )}
                    {" of "}
                    {topProducts.length} products
                  </span>

                  <div className="dashboard-pagination-buttons">
                    <button
                      disabled={currentForecastPage === 1}
                      onClick={() => setForecastPage(currentForecastPage - 1)}
                    >
                      {"<"}
                    </button>

                    <span>
                      {currentForecastPage} / {totalForecastPages}
                    </span>

                    <button
                      disabled={currentForecastPage >= totalForecastPages}
                      onClick={() => setForecastPage(currentForecastPage + 1)}
                    >
                      {">"}
                    </button>
                  </div>
                </div>

              </div>

            </div>
            )}

            </>
            )}

        {/* =========================
            CUSTOMER ANALYTICS
        ========================== */}

        {activePage === "customer" && (
        <>
            <div className="topbar">
            <div>
                <h1>Customer Analytics</h1>
            </div>

            <div className="admin-profile">
              {renderReportButton()}
                <div className="profile-circle">A</div>

                <div>
                <strong>Admin</strong>
                <p>admin001</p>
                </div>
            </div>
            </div>


            {/* CUSTOMER SUMMARY */}

            {/* CUSTOMER VISUAL ANALYTICS */}

            <div className="customer-visual-grid" id="customer-overview">

              <div className="panel customer-visual-panel">

                <div className="demand-status-header">
                  <h3>Customer Segments</h3>

                  <button
                    className="forecast-details-btn"
                    onClick={() => {
                      if (showCustomerDetails) {
                        setShowCustomerDetails(false);

                        document.getElementById("customer-overview")
                          ?.scrollIntoView({
                            behavior: "smooth",
                            block: "start",
                          });
                      } else {
                        setCustomerPage(1);
                        setShowCustomerDetails(true);
                      }
                    }}
                  >
                    {showCustomerDetails ? "Hide Details" : "Details"}
                  </button>
                </div>

                <div className="customer-donut-chart">

                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart>
                      <Pie
                        data={customerChartData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius="65%"
                        outerRadius="90%"
                        stroke="none"
                      >
                        {customerChartData.map((item) => (
                          <Cell
                            key={item.name}
                            fill={item.color}
                          />
                        ))}
                      </Pie>

                      <Tooltip
                        position={{ x: 390, y: 15 }}
                        wrapperStyle={{
                          zIndex: 100,
                          pointerEvents: "none",
                        }}
                        contentStyle={{
                          borderRadius: "8px",
                          border: "1px solid #E5D5DE",
                          fontSize: "12px",
                          boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>

                  <div className="customer-donut-center">
                    <h2>{customerSegmentation.length}</h2>
                    <span>Total Customers</span>
                  </div>

                </div>

                <div className="customer-visual-legend">
                  {customerChartData.map((item) => (
                    <div
                      className="customer-legend-row"
                      key={item.name}
                    >
                      <span
                        className="customer-legend-dot"
                        style={{ background: item.color }}
                      />

                      <span>{item.name}</span>

                      <strong>{item.value}</strong>
                    </div>
                  ))}
                </div>

              </div>

              <div className="panel customer-visual-panel">

                <h3>Customer Behaviour</h3>

                <div className="customer-behaviour-chart">

                  {customerBehaviourData.map((item) => (
                    <div
                      className="customer-behaviour-item"
                      key={item.name}
                    >

                      <div className="customer-behaviour-heading">
                        <span>{item.name}</span>
                        <strong>{item.value}</strong>
                      </div>

                      <div className="customer-behaviour-track">
                        <div
                          className="customer-behaviour-fill"
                          style={{
                            background: item.color,
                            width: `${
                              customerSegmentation.length > 0
                                ? item.value / customerSegmentation.length * 100
                                : 0
                            }%`,
                          }}
                        />
                      </div>

                    </div>
                  ))}

                </div>

              </div>

            </div>

            {/* CUSTOMER TABLE */}

            {showCustomerDetails && (
            
            <div className="panel" id="customer-details-table">

            <div className="customer-page-header">
                <div>
                <h3>Customer Segmentation</h3>
                </div>
            </div>


            <div className="customer-filters">

                <input
                type="text"
                placeholder="Search Customer Name..."
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                />

                <select
                  value={customerSegmentFilter}
                  onChange={(e) => setCustomerSegmentFilter(e.target.value)}
                >
                  <option value="All">All Segments</option>
                  <option value="Normal Customers">Normal Customers</option>
                  <option value="Customers Requiring Attention">
                    Customers Requiring Attention
                  </option>
                </select>

            </div>


            <div className="bottom-panel">

                <table>

                <thead>
                  <tr>
                    <th>Customer Name</th>
                    <th>Segment</th>
                    <th>Total Orders</th>
                    <th>Anomaly Orders</th>
                    <th>Delivery Issue Orders</th>
                  </tr>
                </thead>


                <tbody>
                  {filteredCustomerSegmentation.length === 0 ? (
                    <tr>
                      <td colSpan="5">
                        No customer segmentation data available.
                      </td>
                    </tr>
                  ) : (
                    filteredCustomerSegmentation.slice(
                      (currentCustomerPage - 1) * customerRowsPerPage,
                      currentCustomerPage * customerRowsPerPage
                    ).map((customer, index) => (
                      <tr key={`${customer.Customer_Key}-${index}`}>
                        <td>{customer.Customer_Name}</td>
                        <td>{customer.Segment}</td>
                        <td>{customer.Total_Orders}</td>
                        <td>{customer.Anomaly_Orders}</td>
                        <td>{customer.Issue_Orders}</td>
                      </tr>
                    ))
                  )}
                </tbody>

                </table>

                <div className="dashboard-pagination">

                  <span>
                    Showing {filteredCustomerSegmentation.length === 0
                      ? 0
                      : (currentCustomerPage - 1) * customerRowsPerPage + 1}
                    {" - "}
                    {Math.min(
                      currentCustomerPage * customerRowsPerPage,
                      filteredCustomerSegmentation.length
                    )}
                    {" of "}
                    {filteredCustomerSegmentation.length} customers
                  </span>

                  <div className="dashboard-pagination-buttons">

                    <button
                      disabled={currentCustomerPage === 1}
                      onClick={() => setCustomerPage(currentCustomerPage - 1)}
                    >
                      {"<"}
                    </button>

                    <span>
                      {currentCustomerPage} / {totalCustomerPages}
                    </span>

                    <button
                      disabled={currentCustomerPage >= totalCustomerPages}
                      onClick={() => setCustomerPage(currentCustomerPage + 1)}
                    >
                      {">"}
                    </button>

                  </div>
                </div>

            </div>

            </div>

            )}
        </>
        )}

        {/* =========================
            ANOMALY DETECTION
        ========================== */}

        {activePage === "anomaly" && (
        <>
            <div className="topbar">
            <div>
                <h1>Anomaly Detection</h1>
            </div>

            <div className="admin-profile">
              {renderReportButton()}
                <div className="profile-circle">A</div>

                <div>
                <strong>Admin</strong>
                <p>admin001</p>
                </div>
            </div>
            </div>

            {/* ANOMALY VISUAL OVERVIEW */}

            <div className="anomaly-visual-grid" id="anomaly-overview">

              <div className="panel anomaly-visual-panel">

                <h3>Detection Overview</h3>

                <div className="anomaly-gauge">

                  <svg viewBox="0 0 300 180">

                    <path
                      d="M 40 145 A 110 110 0 0 1 260 145"
                      fill="none"
                      stroke="#F0E4EA"
                      strokeWidth="25"
                      strokeLinecap="round"
                    />

                    <path
                      d="M 40 145 A 110 110 0 0 1 260 145"
                      fill="none"
                      stroke="#C94B65"
                      strokeWidth="25"
                      strokeLinecap="round"
                      pathLength="100"
                      strokeDasharray={`${Math.min(100, anomalyDetectionRate)} 100`}
                      opacity={anomalyDetectionRate > 0 ? 1 : 0}
                    />

                    <text
                      x="150"
                      y="115"
                      textAnchor="middle"
                      fontSize="38"
                      fontWeight="bold"
                      fill="#39212E"
                    >
                      {anomalyLoading
                        ? "..."
                        : anomalyError
                          ? "N/A"
                          : `${anomalyDetectionRate.toFixed(1)}%`}
                    </text>

                    <text
                      x="150"
                      y="137"
                      textAnchor="middle"
                      fontSize="13"
                      fill="#888"
                    >
                      Detection Rate
                    </text>

                    <text
                      x="150"
                      y="166"
                      textAnchor="middle"
                      fontSize="12"
                      fill="#75465D"
                    >
                      {anomalyData.length} of {anomalyTotalTransactions} orders
                    </text>

                  </svg>

                </div>

                <div className="anomaly-gauge-summary">

                  <div>
                    <strong style={{ color: "#C94B65" }}>
                      {anomalyData.length}
                    </strong>
                    <span>Detected</span>
                  </div>

                  <div>
                    <strong style={{ color: "#D9A64D" }}>
                      {anomalyUnderReviewCount}
                    </strong>
                    <span>Under Review</span>
                  </div>

                  <div>
                    <strong style={{ color: "#37956A" }}>
                      {anomalyResolvedCount}
                    </strong>
                    <span>Resolved</span>
                  </div>

                </div>

              </div>

              <div className="panel anomaly-visual-panel">

                <div className="demand-status-header">

                <h3>Anomaly Categories</h3>

                <button
                  className="forecast-details-btn"
                  onClick={() => {
                    if (showAnomalyDetails) {
                      setShowAnomalyDetails(false);

                      document.getElementById("anomaly-overview")
                        ?.scrollIntoView({
                          behavior: "smooth",
                          block: "start",
                        });
                    } else {
                      setAnomalyPage(1);
                      setShowAnomalyDetails(true);
                    }
                  }}
                >
                  {showAnomalyDetails ? "Hide Details" : "Details"}
                </button>

              </div>

                <div className="anomaly-bar-chart">

                  {anomalyChartData.map((item) => (

                    <div
                      className="anomaly-bar-item"
                      key={item.name}
                    >

                      <div className="anomaly-bar-heading">
                        <span>{item.name}</span>
                        <strong>{item.value}</strong>
                      </div>

                      <div className="anomaly-bar-track">

                        <div
                          className="anomaly-bar-fill"
                          style={{
                            background: item.color,
                            width: `${
                              anomalyData.length > 0
                                ? Math.min(
                                    100,
                                    item.value / anomalyData.length * 100
                                  )
                                : 0
                            }%`,
                          }}
                        />

                      </div>

                    </div>

                  ))}

                </div>

              </div>

            </div>

           <div className="panel anomaly-recent-panel">

            <h3>Recent Anomaly Alerts</h3>

            {[...anomalyData]
              .sort((a, b) =>
                new Date(b.Order_Date || 0) -
                new Date(a.Order_Date || 0)
              )
              .slice(0, 3)
              .map((anomaly, index) => (

                <div
                  className="anomaly-recent-row"
                  key={`${anomaly.Order_ID}-${index}`}
                >

                  <span className="anomaly-recent-icon">!</span>

                  <div className="anomaly-recent-info">
                    <strong>{anomaly.Order_ID || "-"}</strong>
                    <span>
                      {anomaly.Anomaly_Reason || "Unusual order pattern"}
                    </span>
                  </div>

                  <strong className="anomaly-recent-score">
                    {Number(anomaly.Anomaly_Score).toFixed(4)}
                  </strong>

                </div>

              ))}

            {anomalyLoading && <p>Loading...</p>}

            {anomalyError && <p>{anomalyError}</p>}

            {!anomalyLoading && !anomalyError &&
              anomalyData.length === 0 && (
                <p>No anomaly alerts.</p>
              )}

          </div>


            {/* ANOMALY TABLE */}

            {showAnomalyDetails && (
            <div className="panel" id="anomaly-details-table">

            <div className="anomaly-page-header">
                <div>
                <h3>Detected Anomalies</h3>

                <p className="anomaly-subtitle">
                </p>
                </div>
            </div>


            <div className="anomaly-filters">

              <input
                type="text"
                placeholder="Search Anomaly ID, Order ID or Customer..."
                value={anomalySearch}
                onChange={(e) => setAnomalySearch(e.target.value)}
              />

              <select
                value={anomalyTypeFilter}
                onChange={(e) => setAnomalyTypeFilter(e.target.value)}
              >
                <option value="All">All Anomaly Types</option>
                <option value="Quantity">High Order Quantity</option>
                <option value="Frequency">Frequent Orders</option>
                <option value="Combined">Combined Patterns</option>
                <option value="Other">Other Anomalies</option>
              </select>

              <select
                value={anomalyStatusFilter}
                onChange={(e) => setAnomalyStatusFilter(e.target.value)}
              >
                <option value="All">All Status</option>
                <option value="Detected">Detected</option>
                <option value="Under Review">Under Review</option>
                <option value="Resolved">Resolved</option>
              </select>

            </div>


            <div className="bottom-panel">

                <table>

                <thead>
                    <tr>
                    <th>Anomaly ID</th>
                    <th>Order ID</th>
                    <th>Customer</th>
                    <th>Anomaly Type</th>
                    <th>Anomaly Score</th>
                    <th>Detected Date</th>
                    <th>Status</th>
                    <th>Action</th>
                    </tr>
                </thead>


                <tbody>
                  {anomalyLoading ? (
                    <tr>
                      <td colSpan="8">Loading anomaly data...</td>
                    </tr>
                  ) : anomalyError ? (
                    <tr>
                      <td colSpan="8">{anomalyError}</td>
                    </tr>
                  ) : filteredAnomalies.length === 0 ? (
                    <tr>
                      <td colSpan="8">No anomalies detected.</td>
                    </tr>
                  ) : (
                    filteredAnomalies.slice(
                      (currentAnomalyPage - 1) * anomalyRowsPerPage,
                      currentAnomalyPage * anomalyRowsPerPage
                    ).map((anomaly, index) => {
                      const status =
                        anomalyReviewStatuses[String(anomaly.Order_ID)] || "Detected";

                      return (
                        <tr key={`${anomaly.Order_ID}-${index}`}>
                          <td>{anomaly.displayId}</td>

                          <td>{anomaly.Order_ID || "-"}</td>

                          <td>{anomaly.Customer_Name || "-"}</td>

                          <td>{anomaly.Anomaly_Reason || "Unusual order pattern"}</td>

                          <td>
                            {Number(anomaly.Anomaly_Score).toFixed(4)}
                          </td>

                          <td>{anomaly.Order_Date || "-"}</td>

                          <td>
                            <span
                              className={`status ${
                                status === "Resolved"
                                  ? "green"
                                  : status === "Under Review"
                                  ? "yellow"
                                  : "red"
                              }`}
                            >
                              {status}
                            </span>
                          </td>

                          <td>
                            <button
                              className="table-action-btn"
                              onClick={() => setSelectedAnomaly(anomaly)}
                            >
                              View
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>

                </table>

                <div className="dashboard-pagination">

                <span>
                  Showing {filteredAnomalies.length === 0
                    ? 0
                    : (currentAnomalyPage - 1) * anomalyRowsPerPage + 1}
                  {" - "}
                  {Math.min(
                    currentAnomalyPage * anomalyRowsPerPage,
                    filteredAnomalies.length
                  )}
                  {" of "}
                  {filteredAnomalies.length} anomalies
                </span>

                <div className="dashboard-pagination-buttons">

                  <button
                    disabled={currentAnomalyPage === 1}
                    onClick={() => setAnomalyPage(currentAnomalyPage - 1)}
                  >
                    {"<"}
                  </button>

                  <span>{currentAnomalyPage} / {totalAnomalyPages}</span>

                  <button
                    disabled={currentAnomalyPage >= totalAnomalyPages}
                    onClick={() => setAnomalyPage(currentAnomalyPage + 1)}
                  >
                    {">"}
                  </button>

                </div>

              </div>

              </div>

              </div>
              )}

              {/* ANOMALY DETAILS MODAL */}
            {selectedAnomaly && (() => {
              const orderId = String(selectedAnomaly.Order_ID || "");
              const status = anomalyReviewStatuses[orderId] || "Detected";

              const reasons = selectedAnomaly.Anomaly_Reason || "";
              const reasonTags = [];

              if (reasons.includes("Unusually high order quantity")) {
                reasonTags.push("High Order Quantity");
              }

              if (reasons.includes("Frequent orders within 7 days")) {
                reasonTags.push("Frequent Orders");
              }

              if (reasonTags.length === 0) {
                reasonTags.push("Unusual Order Pattern");
              }

              const details = [
                ["Order ID", selectedAnomaly.Order_ID || "-"],
                ["Customer", selectedAnomaly.Customer_Name || "-"],
                ["Quantity", `${selectedAnomaly.Quantity ?? 0} units`],
                ["Previous 7 Days", `${selectedAnomaly.Order_Frequency_7D ?? 0} orders`],
                ["Order Date", selectedAnomaly.Order_Date || "-"],
                ["Anomaly Score", Number(selectedAnomaly.Anomaly_Score).toFixed(4)]
              ];

              return (
                <div
                  className="anomaly-modal-overlay"
                  onClick={() => setSelectedAnomaly(null)}
                >
                  <div
                    className="anomaly-modal-content"
                    onClick={(e) => e.stopPropagation()}
                  >

                    <div className="anomaly-modal-header">
                      <div>
                        <h3>Anomaly Details</h3>
                        <p>Review flagged order information</p>
                      </div>

                      <button
                        className="anomaly-modal-close"
                        onClick={() => setSelectedAnomaly(null)}
                      >
                        ×
                      </button>
                    </div>

                    <div className="anomaly-details-grid">
                      {details.map(([label, value]) => (
                        <div className="anomaly-detail-item" key={label}>
                          <span>{label}</span>
                          <strong>{value}</strong>
                        </div>
                      ))}
                    </div>

                    <div className="anomaly-detection-reason">
                      <span className="anomaly-section-label">
                        Detection Reason
                      </span>

                      <div className="anomaly-reason-tags">
                        {reasonTags.map((reason) => (
                          <span className="anomaly-reason-tag" key={reason}>
                            {reason}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="anomaly-review-row">
                      <span>Review Status</span>

                      <span className={`status ${
                        status === "Resolved"
                          ? "green"
                          : status === "Under Review"
                          ? "yellow"
                          : "red"
                      }`}>
                        {status}
                      </span>
                    </div>

                    <div className="anomaly-modal-actions">
                      <button
                        className="anomaly-btn-close"
                        onClick={() => setSelectedAnomaly(null)}
                      >
                        Close
                      </button>

                      {status === "Detected" && (
                        <button
                          disabled={anomalySaving}
                          onClick={() =>
                            updateAnomalyStatus(selectedAnomaly, "Under Review")
                          }
                        >
                          Start Review
                        </button>
                      )}

                      {status === "Under Review" && (
                        <button
                          disabled={anomalySaving}
                          onClick={() =>
                            updateAnomalyStatus(selectedAnomaly, "Resolved")
                          }
                        >
                          Resolve
                        </button>
                      )}
                    </div>

                  </div>
                </div>
              );
            })()}
          </>
          )}

        {/* =========================
            REPORTS
        ========================== */}

        {activePage === "reports" && (
        <>
            <div className="topbar">
            <div>
                <h1>Reports</h1>
                <p>
                View and generate reports for orders, inventory, risks and analytics
                </p>
            </div>

            <div className="admin-profile">
                <div className="profile-circle">A</div>

                <div>
                <strong>Admin</strong>
                <p>admin001</p>
                </div>
            </div>
            </div>


            {/* REPORT SUMMARY */}

            <div className="report-summary-grid">

            <div className="report-summary-card">
                <p>Total Reports</p>
                <h2>36</h2>
                <span className="normal">
                Generated reports
                </span>
            </div>

            <div className="report-summary-card">
                <p>This Month</p>
                <h2>8</h2>
                <span className="normal">
                September 2026
                </span>
            </div>

            <div className="report-summary-card">
                <p>Scheduled</p>
                <h2>4</h2>
                <span className="warning">
                Upcoming reports
                </span>
            </div>

            <div className="report-summary-card">
                <p>Latest Report</p>
                <h2>Today</h2>
                <span className="normal">
                09:30 AM
                </span>
            </div>

            </div>


            {/* REPORT TYPES */}

            <div className="report-type-grid">

            <div className="report-type-card">
                <h3>Order Report</h3>

                <p>
                Summary of total orders, completed orders,
                cancellations and order status.
                </p>

                <button className="report-view-btn">
                View Report
                </button>
            </div>


            <div className="report-type-card">
                <h3>Inventory Report</h3>

                <p>
                Current stock, low-stock products,
                reserved stock and stock shortages.
                </p>

                <button className="report-view-btn">
                View Report
                </button>
            </div>


            <div className="report-type-card">
                <h3>Operational Risk Report</h3>

                <p>
                Risk alerts, risk categories,
                severity levels and resolved issues.
                </p>

                <button className="report-view-btn">
                View Report
                </button>
            </div>


            <div className="report-type-card">
                <h3>Demand Forecast Report</h3>

                <p>
                Predicted product demand,
                demand changes and future stock requirements.
                </p>

                <button className="report-view-btn">
                View Report
                </button>
            </div>


            <div className="report-type-card">
                <h3>Customer Analytics Report</h3>

                <p>
                Customer segments, order behaviour,
                cancellations and return activity.
                </p>

                <button className="report-view-btn">
                View Report
                </button>
            </div>


            <div className="report-type-card">
                <h3>Anomaly Detection Report</h3>

                <p>
                Detected anomalies, unusual transactions
                and anomaly review status.
                </p>

                <button className="report-view-btn">
                View Report
                </button>
            </div>

            </div>


            {/* REPORT HISTORY */}

            <div className="panel">

            <div className="report-page-header">
                <div>
                <h3>Report History</h3>

                <p className="report-subtitle">
                    View previously generated reports
                </p>
                </div>

                <button className="generate-report-btn">
                + Generate Report
                </button>
            </div>


            <div className="report-filters">

                <input
                type="text"
                placeholder="Search Report ID or Report Name..."
                />

                <select>
                <option>All Report Types</option>
                <option>Order Report</option>
                <option>Inventory Report</option>
                <option>Operational Risk Report</option>
                <option>Demand Forecast Report</option>
                <option>Customer Analytics Report</option>
                <option>Anomaly Detection Report</option>
                </select>

                <select>
                <option>All Periods</option>
                <option>Daily</option>
                <option>Weekly</option>
                <option>Monthly</option>
                </select>

            </div>


            <div className="bottom-panel">

                <table>

                <thead>
                    <tr>
                    <th>Report ID</th>
                    <th>Report Name</th>
                    <th>Type</th>
                    <th>Period</th>
                    <th>Generated Date</th>
                    <th>Generated By</th>
                    <th>Action</th>
                    </tr>
                </thead>


                <tbody>

                    <tr>
                    <td>RPT001</td>
                    <td>September Order Summary</td>
                    <td>Order Report</td>
                    <td>Monthly</td>

                    <td>
                        25/09/2026
                        <br />
                        09:30 AM
                    </td>

                    <td>Admin</td>

                    <td>
                        <div className="report-actions">
                        <button className="table-action-btn">
                            View
                        </button>

                        <button className="export-btn">
                            Export
                        </button>
                        </div>
                    </td>
                    </tr>


                    <tr>
                    <td>RPT002</td>
                    <td>Inventory Status Report</td>
                    <td>Inventory Report</td>
                    <td>Weekly</td>

                    <td>
                        24/09/2026
                        <br />
                        04:20 PM
                    </td>

                    <td>Admin</td>

                    <td>
                        <div className="report-actions">
                        <button className="table-action-btn">
                            View
                        </button>

                        <button className="export-btn">
                            Export
                        </button>
                        </div>
                    </td>
                    </tr>


                    <tr>
                    <td>RPT003</td>
                    <td>Operational Risk Analysis</td>
                    <td>Risk Report</td>
                    <td>Weekly</td>

                    <td>
                        23/09/2026
                        <br />
                        03:15 PM
                    </td>

                    <td>Admin</td>

                    <td>
                        <div className="report-actions">
                        <button className="table-action-btn">
                            View
                        </button>

                        <button className="export-btn">
                            Export
                        </button>
                        </div>
                    </td>
                    </tr>


                    <tr>
                    <td>RPT004</td>
                    <td>Demand Forecast Summary</td>
                    <td>Demand Forecast</td>
                    <td>Monthly</td>

                    <td>
                        22/09/2026
                        <br />
                        11:30 AM
                    </td>

                    <td>Admin</td>

                    <td>
                        <div className="report-actions">
                        <button className="table-action-btn">
                            View
                        </button>

                        <button className="export-btn">
                            Export
                        </button>
                        </div>
                    </td>
                    </tr>


                    <tr>
                    <td>RPT005</td>
                    <td>Customer Segmentation Report</td>
                    <td>Customer Analytics</td>
                    <td>Monthly</td>

                    <td>
                        20/09/2026
                        <br />
                        02:45 PM
                    </td>

                    <td>Admin</td>

                    <td>
                        <div className="report-actions">
                        <button className="table-action-btn">
                            View
                        </button>

                        <button className="export-btn">
                            Export
                        </button>
                        </div>
                    </td>
                    </tr>

                </tbody>

                </table>

            </div>

            </div>
        </>
        )}

      </div>

    </div>
  );
}

export default AdminDashboard;