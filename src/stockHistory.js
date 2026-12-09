
import { collection, doc, serverTimestamp } from "firebase/firestore";
import { db, auth } from "./firebase";

export const recordStockHistory = (
  transaction,
  product,
  previousStock,
  newStock,
  actionType,
  userId
) => {
  const uid = auth.currentUser?.uid;

  if (!uid) {
    throw new Error("User is not authenticated.");
  }

  const historyRef = doc(collection(db, "stock_history"));

  transaction.set(historyRef, {
    Product_Code: product.Product_Code,
    Product_Name: product.Product_Name,
    Previous_Stock: previousStock,
    New_Stock: newStock,
    Quantity_Changed: newStock - previousStock,
    Action_Type: actionType,
    Updated_By: userId,
    Updated_By_UID: uid,
    Updated_At: serverTimestamp(),
  });
};
