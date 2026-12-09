import { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import { db } from "./firebase";
import { apiFetch } from "./api";
import {
  doc,
  setDoc,
  getDoc,
  collection,
  getDocs,
  onSnapshot,
  updateDoc,
  addDoc,
  runTransaction,
} from "firebase/firestore";
import {
  BarChart, Bar, XAxis, YAxis, PieChart, Pie, Cell, Tooltip, ResponsiveContainer
} from "recharts";

import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

import { recordStockHistory } from "./stockHistory";

import "./OperatorDashboard.css";

function OperatorDashboard({ onLogout }) {
  const [activePage, setActivePage] = useState("dashboard");
  const [importedOrders, setImportedOrders] = useState([]);
  const [importFileName, setImportFileName] = useState(
    localStorage.getItem("lastImportedFile") || ""
  );
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [selectedRejectedOrder, setSelectedRejectedOrder] = useState(null);
  const [correctionNote, setCorrectionNote] = useState("");
  const [correctionCompleted, setCorrectionCompleted] = useState(false);
  const [sendingForRecheck, setSendingForRecheck] = useState(false);
  const [inventoryData, setInventoryData] = useState([]);
  const [inventorySearch, setInventorySearch] = useState("");
  const [stockFilter, setStockFilter] = useState("All");
  const [newOrderSearch, setNewOrderSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState("All");
  const [processingSearch, setProcessingSearch] = useState("");
  const [processingStatusFilter, setProcessingStatusFilter] = useState("All");
  const [selectedStockItem, setSelectedStockItem] = useState(null);
  const [addStockQty, setAddStockQty] = useState("");
  const [deliverySearch, setDeliverySearch] = useState("");
  const [deliveryStatusFilter, setDeliveryStatusFilter] = useState("All");
  const [showDeliveryHistory, setShowDeliveryHistory] = useState(false);
  const [todayDate, setTodayDate] = useState(
    () => new Date().toLocaleDateString("en-CA")
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setTodayDate(new Date().toLocaleDateString("en-CA"));
    }, 60000);

    return () => clearInterval(timer);
  }, []);
  const [openAlert, setOpenAlert] = useState(null);
  const [fromDashboard, setFromDashboard] = useState(false);
  const [showReportMenu, setShowReportMenu] = useState(false);
  const [deliveryReportType, setDeliveryReportType] = useState("all");

  useEffect(() => {
    setShowReportMenu(false);
  }, [activePage]);
  const [alertPage, setAlertPage] = useState(1);
  const alertRowsPerPage = 5;
  const [newOrderPage, setNewOrderPage] = useState(1);
  const [processingPage, setProcessingPage] = useState(1);
  const [inventoryPage, setInventoryPage] = useState(1);
  const inventoryRowsPerPage = 5;
  const [deliveryPage, setDeliveryPage] = useState(1);
  const deliveryRowsPerPage = 5;
  const processingRowsPerPage = 5;
  const newOrderRowsPerPage = 5;

  useEffect(() => {
  const unsubscribeOrders = onSnapshot(
    collection(db, "orders"),
    (snapshot) => {
      const orders = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

      setImportedOrders(orders);
    },
    (error) => {
      console.error("Error listening to orders:", error);
    }
  );

  const unsubscribeInventory = onSnapshot(
    collection(db, "inventory"),
    (snapshot) => {
      const inventory = snapshot.docs
        .map((doc) => {
          const data = doc.data();

          return {
            ...data,
            id: doc.id,
            Last_Updated: data.Last_Updated?.toDate
              ? data.Last_Updated.toDate().toISOString()
              : data.Last_Updated || "",
          };
        })
        .filter((item) => item.Is_Deleted !== true);

      setInventoryData(inventory);
    },
    (error) => {
      console.error("Error listening to inventory:", error);
    }
  );

  return () => {
    unsubscribeOrders();
    unsubscribeInventory();
  };
}, []);

const formatExcelDate = (value) => {
  if (!value) return "-";

  const numericValue = Number(value);

    if (!isNaN(numericValue) && numericValue > 40000) {
      const excelEpoch = new Date(1899, 11, 30);

      const date = new Date(
        excelEpoch.getTime() +
        numericValue * 24 * 60 * 60 * 1000
      );

      return date.toISOString().split("T")[0];
    }

    return value;
  };

  const newOrders = importedOrders.filter(
  (order) => (order.Order_Status || "New Order") === "New Order"
);

const filteredNewOrders = newOrders.filter((order) => {
  const searchText = newOrderSearch.toLowerCase();

  const matchesSearch =
    String(order.Order_ID || "")
      .toLowerCase()
      .includes(searchText) ||
    String(order.Customer_Name || "")
      .toLowerCase()
      .includes(searchText);

  const matchesPlatform =
    platformFilter === "All" ||
    order.Platform === platformFilter;

  return matchesSearch && matchesPlatform;
});

const totalNewOrderPages = Math.max(
  1,
  Math.ceil(filteredNewOrders.length / newOrderRowsPerPage)
);

const currentNewOrderPage = Math.min(
  newOrderPage,
  totalNewOrderPages
);

useEffect(() => {
  setNewOrderPage(1);
}, [filteredNewOrders.length]);

const processingOrders = importedOrders
  .filter((order) =>
    [
      "Processing",
      "Preparing",
      "Prepared",
      "Waiting QC",
      "Rejected by QC",
      "Hold",
    ].includes(order.Order_Status)
  )
  .sort(
    (a, b) =>
      (Date.parse(b.Processed_At) || 0) -
      (Date.parse(a.Processed_At) || 0)
  );

const filteredProcessingOrders = processingOrders.filter((order) => {
  const searchText = processingSearch.toLowerCase();

  const matchesSearch =
    String(order.Order_ID || "")
      .toLowerCase()
      .includes(searchText) ||
    String(order.Customer_Name || "")
      .toLowerCase()
      .includes(searchText);

  const matchesStatus =
    processingStatusFilter === "All" ||
    order.Order_Status === processingStatusFilter;

  return matchesSearch && matchesStatus;
});

const totalProcessingPages = Math.max(
  1,
  Math.ceil(
    filteredProcessingOrders.length / processingRowsPerPage
  )
);

const currentProcessingPage = Math.min(
  processingPage,
  totalProcessingPages
);

useEffect(() => {
  setProcessingPage(1);
}, [processingSearch, processingStatusFilter]);

const deliveryOrders = importedOrders.filter((order) => {
  const qcPassed =
    order.QC_Status === "Approved" ||
    order.QC_Result === "Passed" ||
    order.QC_Result === "Passed (After Recheck)";

  const approvedOrderStatus =
    order.Order_Status === "QC Approved" ||
    order.Order_Status === "Ready for Delivery";

  const validDeliveryStatus = [
    "Ready",
    "Pending Delivery",
    "Out for Delivery",
    "Delivered",
    "Delivery Delayed",
    "Not Received",
    "Returned",
    "Canceled",
  ].includes(order.Delivery_Status);

  return qcPassed || approvedOrderStatus || validDeliveryStatus;
});


const filteredDeliveryOrders = deliveryOrders.filter((order) => {
  const searchText = deliverySearch.trim().toLowerCase();

  const productNames = (order.items || [])
    .map((item) => item.Product_Name || "")
    .join(" ")
    .toLowerCase();

  const matchesSearch =
    String(order.Order_ID || "").toLowerCase().includes(searchText) ||
    String(order.Customer_Name || "").toLowerCase().includes(searchText) ||
    productNames.includes(searchText);

  const deliveryStatus =
    order.Delivery_Status === "Pending Delivery"
      ? "Ready"
      : order.Delivery_Status ||
        (order.QC_Status === "Approved" ||
        order.QC_Result === "Passed" ||
        order.QC_Result === "Passed (After Recheck)" ||
        order.Order_Status === "QC Approved" ||
        order.Order_Status === "Ready for Delivery"
          ? "Ready"
          : "-");

  const matchesStatus =
    deliveryStatusFilter === "All" ||
    deliveryStatus === deliveryStatusFilter ||
    (
      deliveryStatusFilter === "Issues" &&
      [
        "Delivery Delayed",
        "Not Received",
        "Returned",
        "Canceled"
      ].includes(deliveryStatus)
    );

  return matchesSearch && matchesStatus;
});

const getDeliveryDate = (order) => {
  const dateValue =
    order.Delivered_At ||
    order.Delivery_Updated_At;

  if (!dateValue) return null;

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) return null;

  return date.toLocaleDateString("en-CA");
};

const isDeliveryHistory = (order) => {
  const completedStatuses = [
    "Delivered",
    "Canceled",
    "Cancelled",
    "Not Received",
    "Returned"
  ];

  const deliveryDate = getDeliveryDate(order);

  return (
    completedStatuses.includes(order.Delivery_Status) &&
    deliveryDate !== null &&
    deliveryDate < todayDate
  );
};

const deliverySummaryOrders = deliveryOrders.filter(
  (order) =>
    showDeliveryHistory
      ? isDeliveryHistory(order)
      : !isDeliveryHistory(order)
);

const displayedDeliveryOrders = filteredDeliveryOrders.filter(
  (order) =>
    showDeliveryHistory
      ? isDeliveryHistory(order)
      : !isDeliveryHistory(order)
);

const totalDeliveryPages = Math.max(
  1,
  Math.ceil(displayedDeliveryOrders.length / deliveryRowsPerPage)
);

const currentDeliveryPage = Math.min(
  deliveryPage,
  totalDeliveryPages
);

useEffect(() => {
  setDeliveryPage(1);
}, [deliverySearch, deliveryStatusFilter, showDeliveryHistory]);


const updateInventoryStock = async (inventoryItem, stockUpdates) => {
  const updatedAt = new Date().toISOString();

  const productRef = doc(
    db,
    "inventory",
    inventoryItem.id
  );

  await setDoc(
    productRef,
    {
      ...stockUpdates,
      Last_Updated: updatedAt,
    },
    { merge: true }
  );

  const updatedSnap = await getDoc(productRef);

  if (updatedSnap.exists()) {
    const updatedProduct = {
      id: updatedSnap.id,
      ...updatedSnap.data(),
    };

    setInventoryData((prevInventory) =>
      prevInventory.map((stock) =>
        stock.id === updatedProduct.id
          ? updatedProduct
          : stock
      )
    );
  }
};

const handleProcessOrder = async (
  orderToProcess = selectedOrder,
  inventorySource = inventoryData
) => {
  if (!orderToProcess) return;

  const orderRef = doc(
  db,
  "orders",
  orderToProcess.Order_ID
);

  try {
  await runTransaction(db, async (transaction) => {
    const orderSnapshot = await transaction.get(orderRef);

    if (!orderSnapshot.exists()) {
      throw new Error("Order not found.");
    }

    const latestOrder = orderSnapshot.data();

    if (
      latestOrder.Stock_Status === "Reserved" ||
      !["New Order", "Hold"].includes(
        latestOrder.Order_Status || "New Order"
      )
    ) {
      return;
    }

    const orderItems =
      Array.isArray(latestOrder.items) &&
      latestOrder.items.length > 0
        ? latestOrder.items
        : [
            {
              Product_Code: latestOrder.Product_Code || "",
              Product_Name: latestOrder.Product_Name || "",
              Quantity: Number(latestOrder.Quantity || 0),
            },
          ];

    const requiredStock = new Map();
let enoughStock = true;

const normalize = (value) =>
  String(value || "").trim().toUpperCase();

for (const item of orderItems) {
  const code = normalize(item.Product_Code);
  const name = normalize(item.Product_Name);
  const qty = Number(item.Quantity || 0);

  if (!Number.isSafeInteger(qty) || qty <= 0) {
    throw new Error("Invalid order quantity.");
  }

  const inventoryItem =
    inventorySource.find(
      (stock) => code && normalize(stock.Product_Code) === code
    ) ||
    inventorySource.find(
      (stock) => name && normalize(stock.Product_Name) === name
    );

  if (!inventoryItem) {
    enoughStock = false;
    break;
  }

  requiredStock.set(
    inventoryItem.id,
    (requiredStock.get(inventoryItem.id) || 0) + qty
  );
}

const stockUpdates = [];
const processedAt = new Date().toISOString();

if (enoughStock) {
  for (const [productId, qty] of requiredStock) {
    const productRef = doc(db, "inventory", productId);
    const snapshot = await transaction.get(productRef);

    if (!snapshot.exists() || snapshot.data().Is_Deleted) {
      enoughStock = false;
      break;
    }

    const data = snapshot.data();
    const current = Number(data.Current_Stock || 0);
    const reserved = Number(data.Reserved_Stock || 0);
    const available = current - reserved;

    if (available < qty) {
      enoughStock = false;
      break;
    }

    stockUpdates.push({
      productRef,
      updates: {
        Reserved_Stock: reserved + qty,
        Available_Stock: available - qty,
        Last_Updated: processedAt,
      },
    });
  }
}

if (enoughStock) {
  for (const stock of stockUpdates) {
    transaction.update(stock.productRef, stock.updates);
  }

  transaction.update(orderRef, {
    Order_Status: "Processing",
    Stock_Status: "Reserved",
    Processed_At: processedAt,
  });
} else {
  transaction.update(orderRef, {
    Order_Status: "Hold",
    Stock_Status: "Waiting Stock",
    Processed_At: processedAt,
  });
}

    });

setSelectedOrder(null);

  } catch (error) {
      console.error("Error processing order:", error);
    }
  };


const importInventoryFromMaster = async () => {
  try {
    const response = await fetch(
      "/data/FYP_Master_All_43_Products_Related.xlsx"
    );

    const arrayBuffer = await response.arrayBuffer();

    const workbook = XLSX.read(arrayBuffer, {
      type: "array",
    });

    const worksheet = workbook.Sheets["Stock_Model_Input"];

    const stockData = XLSX.utils.sheet_to_json(worksheet);

    // Cari latest year dan month untuk setiap product
    const latestStock = {};

    stockData.forEach((row) => {
      const productCode = row.Product_Code;

      if (!productCode) return;

      const currentKey =
        Number(row.Year) * 100 +
        Number(row.Month_Number);

      const existingKey = latestStock[productCode]
        ? Number(latestStock[productCode].Year) * 100 +
          Number(latestStock[productCode].Month_Number)
        : 0;

      if (currentKey > existingKey) {
        latestStock[productCode] = row;
      }
    });

    const inventoryList = Object.values(latestStock);

    for (const item of inventoryList) {
    const productRef = doc(
      db, "inventory", String(item.Product_Code)
    );

    const existingProduct = await getDoc(productRef);

    if (existingProduct.exists()) {
      continue;
    }

    const currentStock = Number(item.Ending_Stock || 0);

        await setDoc(
        doc(db, "inventory", String(item.Product_Code)),
        {
          Product_Code: String(item.Product_Code),
          Product_Name: item.Product_Name || "",
          Current_Stock: currentStock,
          Reserved_Stock: 0,
          Available_Stock: currentStock,
          Reorder_Level: Number(item.Reorder_Level || 0),
          Safety_Stock: Number(item.Safety_Stock || 0),
          Lead_Time_Days: Number(item.Lead_Time_Days || 0),
          Stock_Year: Number(item.Year),
          Stock_Month: Number(item.Month_Number),
          Last_Updated: new Date().toISOString(),
        },
        { merge: true }
      );
    }

    console.log(
      `${inventoryList.length} inventory products uploaded successfully`
    );

  } catch (error) {
    console.error("Error importing inventory:", error);
  }
};

const syncInventoryToFirebase = async () => {
  try {
    const response = await apiFetch("/inventory");
    const result = await response.json();

    const inventoryData = result.data || result;

    for (const item of inventoryData) {
    const productRef = doc(
      db, "inventory", String(item.Product_Code)
    );

    const existingProduct = await getDoc(productRef);

    if (existingProduct.exists()) {
      continue;
    }

    await setDoc(
        doc(db, "inventory", item.Product_Code),
        {
          Product_Code: item.Product_Code,
          Product_Name: item.Product_Name,
          Current_Stock: item.Current_Stock,
          Reserved_Stock: item.Reserved_Stock,
          Available_Stock: item.Available_Stock,
          Reorder_Level: item.Reorder_Level,
          Safety_Stock: item.Safety_Stock,
          Lead_Time_Days: item.Lead_Time_Days,
          Stock_Year: item.Stock_Year,
          Stock_Month: item.Stock_Month,
          Last_Updated: new Date().toISOString(),
        },
        { merge: true }
      );
    }

    console.log("Inventory synced to Firebase successfully");
    alert("Inventory synced successfully");
  } catch (error) {
    console.error("Error syncing inventory:", error);
    alert("Failed to sync inventory");
  }
};

const handleStartPreparing = async (order) => {
  try {
    const preparingAt = new Date().toISOString();

    await setDoc(
      doc(db, "orders", order.Order_ID),
      {
        Order_Status: "Preparing",
        Preparing_At: preparingAt,
      },
      { merge: true }
    );

    setImportedOrders((prevOrders) =>
      prevOrders.map((item) =>
        item.Order_ID === order.Order_ID
          ? {
              ...item,
              Order_Status: "Preparing",
              Preparing_At: preparingAt,
            }
          : item
      )
    );

  } catch (error) {
    console.error("Error starting preparation:", error);
  }
};

const handleMarkPrepared = async (order) => {
  try {
    const preparedAt = new Date().toISOString();

    await setDoc(
      doc(db, "orders", order.Order_ID),
      {
        Order_Status: "Prepared",
        Prepared_At: preparedAt,
      },
      { merge: true }
    );

    setImportedOrders((prevOrders) =>
      prevOrders.map((item) =>
        item.Order_ID === order.Order_ID
          ? {
              ...item,
              Order_Status: "Prepared",
              Prepared_At: preparedAt,
            }
          : item
      )
    );

  } catch (error) {
    console.error("Error marking order as prepared:", error);
  }
};

const handleSendToQC = async (order) => {
  try {
    const orderRef = doc(db, "orders", order.Order_ID);

    const sentTime = new Date().toISOString();

    await setDoc(
      orderRef,
      {
        Order_Status: "Waiting QC",
        QC_Status: "Pending",
        Sent_To_QC_At: sentTime,
        QC_Viewed: false,
      },
      { merge: true }
    );

    setImportedOrders((prevOrders) =>
      prevOrders.map((item) =>
        item.Order_ID === order.Order_ID
          ? {
              ...item,
              Order_Status: "Waiting QC",
              QC_Status: "Pending",
              Sent_To_QC_At: sentTime,
              QC_Viewed: false,
            }
          : item
      )
    );

    alert(`${order.Order_ID} has been sent to QC.`);
  } catch (error) {
    console.error("Error sending order to QC:", error);
    alert("Failed to send order to QC.");
  }
};

const handleSendBackToQC = async (order) => {
  try {
    const sentTime = new Date().toISOString();

    await setDoc(
      doc(db, "orders", order.Order_ID),
      {
        Order_Status: "Waiting QC",
        QC_Status: "Recheck",
        Sent_To_QC_At: sentTime,
        QC_Viewed: false,
      },
      { merge: true }
    );

    setImportedOrders((prevOrders) =>
      prevOrders.map((item) =>
        item.Order_ID === order.Order_ID
          ? {
              ...item,
              Order_Status: "Waiting QC",
              QC_Status: "Recheck",
              Sent_To_QC_At: sentTime,
              QC_Viewed: false,
            }
          : item
      )
    );

    setSelectedOrder(null);

    alert(`${order.Order_ID} has been sent back to QC for recheck.`);
  } catch (error) {
    console.error("Error sending order back to QC:", error);
    alert("Failed to send order back to QC.");
  }
};



const handleDeliveryStatus = async (order, newStatus) => {
  try {
    const orderRef = doc(db, "orders", order.Order_ID);
    const updatedAt = new Date().toISOString();

    const statusChanged = await runTransaction(db, async (transaction) => {
      const orderSnapshot = await transaction.get(orderRef);

      if (!orderSnapshot.exists()) {
        throw new Error("Order not found.");
      }

      const latestOrder = orderSnapshot.data();

      if (latestOrder.Delivery_Status === newStatus) {
        return false;
      }

      // PREVENT CHANGES TO CLOSED ORDERS
      if (
        ["Canceled", "Cancelled", "Returned"].includes(
          latestOrder.Delivery_Status
        )
      ) {
        throw new Error("This delivery is already closed.");
      }

      if (
        (latestOrder.Delivered_At ||
          latestOrder.Delivery_Status === "Delivered") &&
        newStatus !== "Returned"
      ) {
        throw new Error("Delivered orders cannot be canceled or reopened.");
      }

      const isStockOut =
        newStatus === "Delivered" &&
        !latestOrder.Delivered_At;

      const isCanceled = newStatus === "Canceled";

      // VALIDATE STOCK RESERVATION
      if (
        (isStockOut || isCanceled) &&
        latestOrder.Stock_Status !== "Reserved"
      ) {
        throw new Error("Order has no active stock reservation.");
      }

      // CONFIRM CANCELED ITEMS ARE BACK IN INVENTORY
      if (isStockOut || isCanceled) {
        const requiredStock = new Map();

        const normalize = (value) =>
          String(value || "").trim().toUpperCase();

        const orderItems = latestOrder.items?.length
          ? latestOrder.items
          : [latestOrder];

        for (const item of orderItems) {
          const code = normalize(item.Product_Code);
          const name = normalize(item.Product_Name);
          const qty = Number(item.Quantity || 0);

          const inventoryItem =
            inventoryData.find(
              (stock) => code && normalize(stock.Product_Code) === code
            ) ||
            inventoryData.find(
              (stock) => name && normalize(stock.Product_Name) === name
            );

          if (!inventoryItem) {
            throw new Error("Inventory product not found.");
          }

          if (!Number.isSafeInteger(qty) || qty <= 0) {
            throw new Error("Invalid quantity.");
          }

          requiredStock.set(
            inventoryItem.id,
            (requiredStock.get(inventoryItem.id) || 0) + qty
          );
        }

        const stockUpdates = [];

        for (const [productId, qty] of requiredStock) {
          const productRef = doc(db, "inventory", productId);
          const snapshot = await transaction.get(productRef);

          if (!snapshot.exists() || snapshot.data().Is_Deleted) {
            throw new Error("Product no longer exists.");
          }

          const data = snapshot.data();

          const current = Number(data.Current_Stock || 0);
          const reserved = Number(data.Reserved_Stock || 0);

          if (current < reserved || reserved < qty) {
            throw new Error("Insufficient reserved stock.");
          }

          // DELIVERED: DEDUCT STOCK
          // CANCELED: KEEP CURRENT STOCK
          const newCurrentStock = isStockOut
            ? current - qty
            : current;

          const newReservedStock = reserved - qty;

          const newAvailableStock =
            newCurrentStock - newReservedStock;

          stockUpdates.push({
            productRef,
            product: data,
            previousStock: current,
            newStock: newCurrentStock,
            updates: {
              Current_Stock: newCurrentStock,
              Reserved_Stock: newReservedStock,
              Available_Stock: newAvailableStock,
              Last_Updated: updatedAt,
            },
          });
        }

        for (const stock of stockUpdates) {
          transaction.update(stock.productRef, stock.updates);

          // RECORD STOCK OUT HISTORY
          if (isStockOut) {
            recordStockHistory(
              transaction,
              stock.product,
              stock.previousStock,
              stock.newStock,
              "Stock Out",
              "operator001"
            );
          }
        }
      }

      // UPDATE ORDER STATUS
      transaction.update(orderRef, {
        Delivery_Status: newStatus,
        Delivery_Updated_At: updatedAt,

        ...(isStockOut
          ? {
              Delivered_At: updatedAt,
              Stock_Status: "Deducted",
            }
          : {}),

        ...(isCanceled
          ? {
              Stock_Status: "Released",
              Stock_Released_At: updatedAt,
            }
          : {}),

        ...(newStatus === "Returned" &&
        !latestOrder.Return_QC_Status
          ? {
              Return_QC_Status: "Pending",
              Return_Requested_At: updatedAt,
              Return_QC_Viewed: false,
            }
          : {}),
      });

      // RECORD DELIVERY ISSUES
      if (
        [
          "Delivery Delayed",
          "Not Received",
          "Returned",
          "Canceled",
        ].includes(newStatus)
      ) {
        const issueRef = doc(collection(db, "delivery_issues"));

        transaction.set(issueRef, {
          Order_ID: order.Order_ID,
          Customer_Name: latestOrder.Customer_Name || "-",
          items: latestOrder.items || [],
          Delivery_Issue_Type: newStatus,
          Delivery_Issue_At: updatedAt,
          Source: "Operator",
        });
      }

      return true;
    });

    if (!statusChanged) return;

  } catch (error) {
    console.error("Error updating delivery status:", error);
    alert(error.message || "Failed to update delivery status.");
  }
};



const totalProducts = inventoryData.length;

const totalAvailableStock = inventoryData.reduce(
  (total, item) => total + Number(item.Available_Stock || 0),
  0
);

const lowStockCount = inventoryData.filter((item) => {
  const available = Number(item.Available_Stock || 0);
  const reorder = Number(item.Reorder_Level || 0);

  return available > 0 && available <= reorder;
}).length;

const outOfStockCount = inventoryData.filter(
  (item) => Number(item.Available_Stock || 0) <= 0
).length;

const filteredInventory = inventoryData.filter((item) => {
  const available = Number(item.Available_Stock || 0);
  const reorder = Number(item.Reorder_Level || 0);
  const safety = Number(item.Safety_Stock || 0);

  let status = "Available";

  if (available <= 0) {
    status = "Out of Stock";
  } else if (available <= safety) {
    status = "Critical";
  } else if (available <= reorder) {
    status = "Low Stock";
  }

  const matchesSearch =
    item.Product_Name?.toLowerCase().includes(
      inventorySearch.toLowerCase()
    ) ||
    item.Product_Code?.toLowerCase().includes(
      inventorySearch.toLowerCase()
    );

  const matchesFilter =
    stockFilter === "All" ||
    status === stockFilter;

  return matchesSearch && matchesFilter;
});

const totalInventoryPages = Math.max(
  1,
  Math.ceil(filteredInventory.length / inventoryRowsPerPage)
);

const currentInventoryPage = Math.min(
  inventoryPage,
  totalInventoryPages
);

useEffect(() => {
  setInventoryPage(1);
}, [inventorySearch, stockFilter]);

const criticalStockCount = inventoryData.filter((item) => {
  const available = Number(item.Available_Stock || 0);
  const safety = Number(item.Safety_Stock || 0);

  return available > 0 && available <= safety;
}).length;

const lowOnlyStockCount = inventoryData.filter((item) => {
  const available = Number(item.Available_Stock || 0);
  const safety = Number(item.Safety_Stock || 0);
  const reorder = Number(item.Reorder_Level || 0);

  return available > safety && available <= reorder;
}).length;

const stableStockCount = inventoryData.filter((item) => {
  const available = Number(item.Available_Stock || 0);
  const reorder = Number(item.Reorder_Level || 0);

  return available > reorder;
}).length;

const waitingQCCount = importedOrders.filter(
  (order) => order.Order_Status === "Waiting QC"
).length;


const readyDeliveryCount = deliveryOrders.filter(
  (order) =>
    order.Delivery_Status === "Ready" ||
    order.Delivery_Status === "Pending Delivery" ||
    (!order.Delivery_Status &&
      (order.QC_Status === "Approved" ||
        order.Order_Status === "QC Approved"))
).length;

const outForDeliveryCount = deliveryOrders.filter(
  (order) => order.Delivery_Status === "Out for Delivery"
).length;

const deliveredCount = deliveryOrders.filter(
  (order) => order.Delivery_Status === "Delivered"
).length;


const lowStockAlertCount = inventoryData.filter((item) => {
  const available = Number(item.Available_Stock || 0);
  const reorder = Number(item.Reorder_Level || 0);

  return available <= reorder;
}).length;


const outOfStockProducts = inventoryData.filter((item) => {
  const available = Number(item.Available_Stock || 0);
  return available <= 0;
});

const lowStockProducts = inventoryData.filter((item) => {
  const available = Number(item.Available_Stock || 0);
  const reorder = Number(item.Reorder_Level || 0);

  return available > 0 && available <= reorder;
});

const pendingOrders = importedOrders.filter((order) => {
  if (order.Order_Status !== "New Order") return false;

  const orderDate = formatExcelDate(order.Order_Date);
  const orderTime = order.Order_Time || "00:00";
  const receivedAt = new Date(`${orderDate} ${orderTime}`);

  if (Number.isNaN(receivedAt.getTime())) return false;

  const hoursWaiting =
    (Date.now() - receivedAt.getTime()) / (1000 * 60 * 60);

  return hoursWaiting > 2;
});

const deliveryProblemStatuses = [
  "Delivery Delayed",
  "Not Received",
  "Returned",
  "Canceled",
];

const deliveryProblemOrders = importedOrders.filter((order) =>
  deliveryProblemStatuses.includes(order.Delivery_Status)
);

const qcRejectedOrders = importedOrders.filter(
  (order) => order.Order_Status === "Rejected by QC"
);

const recentlyUpdatedStock = inventoryData
  .filter((item) => item.Last_Updated)
  .sort(
    (a, b) =>
      new Date(b.Last_Updated) - new Date(a.Last_Updated)
  )[0];


const processingCount = processingOrders.filter(
  (order) => order.Order_Status === "Processing"
).length;

const preparingCount = processingOrders.filter(
  (order) => order.Order_Status === "Preparing"
).length;

const preparedCount = processingOrders.filter(
  (order) => order.Order_Status === "Prepared"
).length;

const holdCount = processingOrders.filter(
  (order) => order.Order_Status === "Hold"
).length;

const rejectedByQCCount = processingOrders.filter(
  (order) => order.Order_Status === "Rejected by QC"
).length;


const handleAddStock = async () => {
  if (!selectedStockItem) return;

  const qtyToAdd = Number(addStockQty);

  if (!Number.isSafeInteger(qtyToAdd) || qtyToAdd <= 0) {
    alert("Please enter a valid quantity.");
    return;
  }

  try {
    const productRef = doc(
      db, "inventory", selectedStockItem.id
    );

    const updatedProduct = await runTransaction(
      db,
      async (transaction) => {
        const snapshot = await transaction.get(productRef);

        if (!snapshot.exists() || snapshot.data().Is_Deleted) {
          throw new Error("Product no longer exists.");
        }

        const data = snapshot.data();

        const newCurrentStock =
          Number(data.Current_Stock || 0) + qtyToAdd;

        const newAvailableStock =
          newCurrentStock - Number(data.Reserved_Stock || 0);

        const updates = {
          Current_Stock: newCurrentStock,
          Available_Stock: newAvailableStock,
          Last_Updated: new Date().toISOString(),
        };

        transaction.update(productRef, updates);

        // RECORD STOCK HISTORY
        recordStockHistory(
          transaction,
          data,
          Number(data.Current_Stock || 0),
          newCurrentStock,
          "Stock In",
          "operator001"
        );

        return {
          ...data,
          ...updates,
          id: snapshot.id,
        };
      }
    );


    const latestInventory = inventoryData.map((item) =>
      item.id === updatedProduct.id
        ? updatedProduct
        : item
    );

await recheckHoldOrders(latestInventory);

    alert(
      `${qtyToAdd} unit(s) added to ${selectedStockItem.Product_Name}.`
    );

    setSelectedStockItem(null);
    setAddStockQty("");

  } catch (error) {
    console.error("Error adding stock:", error);
    alert(error.message || "Failed to add stock.");
  }
};

const recheckHoldOrders = async (latestInventory) => {
  const holdOrders = importedOrders.filter(
    (order) => order.Order_Status === "Hold"
  );

  for (const order of holdOrders) {
    const orderItems = order.items || [];

    const enoughStock = orderItems.every((item) => {
      const inventoryItem = latestInventory.find((stock) => {
        const stockCode = String(stock.Product_Code || "")
          .trim()
          .toUpperCase();

        const stockName = String(stock.Product_Name || "")
          .trim()
          .toUpperCase();

        const orderCode = String(item.Product_Code || "")
          .trim()
          .toUpperCase();

        const orderName = String(item.Product_Name || "")
          .trim()
          .toUpperCase();

        return (
          stockCode === orderCode ||
          stockName === orderName
        );
      });

      if (!inventoryItem) return false;

      return (
        Number(inventoryItem.Available_Stock || 0) >=
        Number(item.Quantity || 0)
      );
    });

    if (enoughStock) {
      await handleProcessOrder(order, latestInventory);
    }
  }
};

const handleSendForRecheck = async () => {
  if (!selectedRejectedOrder || sendingForRecheck) return;

  if (!correctionNote.trim() || !correctionCompleted) {
    alert("Please describe and confirm the corrections first.");
    return;
  }

  setSendingForRecheck(true);

  try {
    const orderRef = doc(
      db,
      "orders",
      selectedRejectedOrder.Order_ID
    );

    await updateDoc(orderRef, {
      Order_Status: "Waiting QC",
      QC_Status: "Recheck",
      QC_Result: "Recheck",

      QC_Viewed: false,

      Operator_Correction_Note: correctionNote.trim(),
      Operator_Corrected_At: new Date().toISOString(),

      Sent_To_QC_At: new Date().toISOString(),
    });

    await addDoc(collection(db, "qc_inspections"), {
      Order_ID: selectedRejectedOrder.Order_ID,
      Customer_Name: selectedRejectedOrder.Customer_Name || "-",
      items: selectedRejectedOrder.items || [],

      QC_Result: "Recheck",
      QC_Inspected_At: new Date().toISOString(),

      QC_Reject_Note: selectedRejectedOrder.QC_Reject_Note || "",
      Operator_Correction_Note: correctionNote.trim(),

      QC_Rejected_Products:
        selectedRejectedOrder.QC_Rejected_Products || [],

      Inspector: "Pending QC Reinspection",
    });

    setImportedOrders((prevOrders) =>
      prevOrders.map((order) =>
        order.Order_ID === selectedRejectedOrder.Order_ID
          ? {
              ...order,
              Order_Status: "Waiting QC",
              QC_Status: "Recheck",
              QC_Result: "Recheck",
              Operator_Correction_Note: correctionNote.trim(),
            }
          : order
      )
    );

    setSelectedRejectedOrder(null);
    setCorrectionNote("");
    setCorrectionCompleted(false);

    alert("Order successfully sent to QC for reinspection.");
  } catch (error) {
    console.error("Error sending order for recheck:", error);
    alert("Failed to send order for recheck.");
  } finally {
    setSendingForRecheck(false);
  }
};

const generateReport = (action) => {
  const pdf = new jsPDF("landscape", "mm", "a4");

  const reports = {
    dashboard: {
      title: "Operator Dashboard",
      head: ["Category", "Total"],
      rows: [
        ["New Orders", newOrders.length],
        ["Processing", processingCount],
        ["Waiting QC", waitingQCCount],
        ["QC Rejected", rejectedByQCCount],
        ["Total Products", totalProducts],
        ["Low Stock Alerts", lowStockAlertCount],
        ["Delivered", deliveredCount],
        ["Delivery Issues", deliveryProblemOrders.length],
      ],
    },

    newOrders: {
      title: "New Orders",
      head: ["Order ID", "Customer", "Platform", "Status"],
      rows: newOrders.map((order) => [
        order.Order_ID,
        order.Customer_Name,
        order.Platform || "-",
        order.Order_Status || "New Order",
      ]),
    },

    processing: {
      title: "Order Processing",
      head: ["Order ID", "Customer", "Order Status", "Stock Status"],
      rows: processingOrders.map((order) => [
        order.Order_ID,
        order.Customer_Name,
        order.Order_Status,
        order.Stock_Status || "-",
      ]),
    },

    inventory: {
      title: "Inventory",
      head: [
        "Product Code",
        "Product Name",
        "Current Stock",
        "Reserved Stock",
        "Available Stock",
      ],
      rows: inventoryData.map((item) => [
        item.Product_Code,
        item.Product_Name,
        item.Current_Stock,
        item.Reserved_Stock,
        item.Available_Stock,
      ]),
    },

    delivery: {
  title:
    deliveryReportType === "current"
      ? "Current Delivery"
      : deliveryReportType === "history"
      ? "Delivery History"
      : "All Deliveries",

  head: ["Order ID", "Customer", "Delivery Status"],

  rows: deliveryOrders
    .filter((order) => {
      if (deliveryReportType === "current") {
        return !isDeliveryHistory(order);
      }

      if (deliveryReportType === "history") {
        return isDeliveryHistory(order);
      }

      return true;
    })
    .map((order) => [
      order.Order_ID,
      order.Customer_Name,
      order.Delivery_Status || "Ready",
    ]),
},
  };

  const report = reports[activePage] || reports.dashboard;

  pdf.setFillColor(72, 35, 53);
  pdf.rect(0, 0, 297, 32, "F");

  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(22);
  pdf.text("KasyTrack 360", 14, 13);

  pdf.setFontSize(13);
  pdf.text(report.title + " Report", 14, 24);

  pdf.setTextColor(57, 33, 46);
  pdf.setFontSize(10);

  pdf.text(
    "Generated: " + new Date().toLocaleString("en-GB"),
    14,
    42
  );

  autoTable(pdf, {
    startY: 49,
    head: [report.head],
    body: report.rows,
    theme: "grid",
      didParseCell: (data) => {
    if (
      activePage === "inventory" &&
      data.section === "body"
    ) {
      const available = Number(data.row.raw[4]);

      if (available <= 0) {
        data.cell.styles.fillColor = [252, 224, 224];
        data.cell.styles.textColor = [185, 28, 28];
        data.cell.styles.fontStyle = "bold";
      }
    }
  },
    headStyles: {
      fillColor: [117, 70, 93],
      textColor: [255, 255, 255],
    },
    alternateRowStyles: {
      fillColor: [248, 244, 246],
    },
    styles: {
      fontSize: 10,
      cellPadding: 4,
    },
  });

  const filename =
    `KasyTrack 360_Operator_${report.title.replaceAll(" ", "_")}_${todayDate}.pdf`;

  if (action === "download") {
    pdf.save(filename);
  } else {
    const url = pdf.output("bloburl");
    window.open(url, "_blank");
  }

  setShowReportMenu(false);
};

const renderReportButton = () => (
  <div className="operator-report-wrapper">
    <button
      className="operator-report-btn"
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

      Report <span>▾</span>
    </button>

    {showReportMenu && (
      <div className="operator-report-menu">

        {activePage === "delivery" && (
          <div className="delivery-report-options">

            <strong>Select Report Type</strong>

            {[
              { value: "current", label: "Current Delivery" },
              { value: "history", label: "Delivery History" },
              { value: "all", label: "All Deliveries" }
            ].map((option) => (
              <label key={option.value}>
                <input
                  type="radio"
                  name="deliveryReportType"
                  value={option.value}
                  checked={deliveryReportType === option.value}
                  onChange={(e) =>
                    setDeliveryReportType(e.target.value)
                  }
                />
                {option.label}
              </label>
            ))}

          </div>
        )}

        <button onClick={() => generateReport("view")}>
          View
        </button>

        <button onClick={() => generateReport("download")}>
          Download
        </button>
      </div>
    )}
  </div>
);

  return (
    <div className="operator-layout">

      <aside className="operator-sidebar">
        <div>
          <h2 className="operator-brand">KasyTrack 360</h2>

          <nav>

            <a
              className={
                activePage === "dashboard"
                  ? "operator-active"
                  : ""
              }
              onClick={() => {
                setFromDashboard(false);
                setOpenAlert(null);
                setActivePage("dashboard");
              }}
            >
              Dashboard
            </a>

            <a
              className={
                activePage === "newOrders"
                  ? "operator-active"
                  : ""
              }
              onClick={() => setActivePage("newOrders")}
            >
              New Orders
            </a>

            <a
                className={
                    activePage === "processing"
                    ? "operator-active"
                    : ""
                }
                onClick={() => setActivePage("processing")}
                >
                Order Processing
                </a>
            <a
                className={
                    activePage === "inventory"
                    ? "operator-active"
                    : ""
                }
                onClick={() => {
                  setFromDashboard(false);
                  setActivePage("inventory");
                }}
                >
                Inventory
                </a>
            <a
                className={
                    activePage === "delivery"
                    ? "operator-active"
                    : ""
                }
                onClick={() => {
                  setFromDashboard(false);
                  setActivePage("delivery");
                }}
                >
                Delivery Status
                </a>
          </nav>
        </div>

        <button
          className="operator-logout"
          onClick={onLogout}
        >
          Logout
        </button>
      </aside>


      <main
        className={`operator-main ${
          activePage === "dashboard" && openAlert
            ? "operator-alert-mode"
            : ""
        } ${activePage === "newOrders" ? "operator-new-orders-mode" : ""}
          ${activePage === "processing" ? "operator-processing-mode" : ""}
          ${activePage === "inventory" ? "operator-inventory-mode" : ""}
          ${activePage === "delivery" ? "operator-delivery-mode" : ""}`}
      >

        {/* =========================
            DASHBOARD
        ========================== */}

        {activePage === "dashboard" && (
          <>
            <div className="operator-topbar operator-dashboard-header">

              <div className="operator-dashboard-date">
                <div className="operator-date-top">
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

                <span className="operator-dashboard-day">
                  {new Date().toLocaleDateString("en-GB", {
                    weekday: "long"
                  })}
                </span>
              </div>

              <svg
                className="operator-header-wave"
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

              <div className="operator-dashboard-heading">
                <h1>Operator Dashboard</h1>
                <p>Welcome back, Operator!</p>
              </div>

              <div className="operator-profile">
                 {renderReportButton()}

                <div className="operator-profile-circle">
                  O
                </div>

                <div>
                  <strong>Operator</strong>
                  <p>operator001</p>
                </div>

              </div>
            </div>
              
            {/* OPERATIONAL ALERTS */}
            <div className="operator-alerts-overview">

              <h3>Operational Alerts</h3>

              <div className="operator-alerts-grid">

                {[
                  {
                    label: "Delivery Issues",
                    count: deliveryProblemOrders.length,
                    key: "deliveryProblems",
                    color: "#FFB9C0",
                    icon: "truck",
                    rows: deliveryProblemOrders
                  },
                  {
                    label: "QC Rejected",
                    count: qcRejectedOrders.length,
                    key: "qcRejected",
                    color: "#FFB9C0",
                    icon: "clipboard",
                    rows: qcRejectedOrders
                  },
                  {
                    label: "Pending Orders",
                    count: pendingOrders.length,
                    key: "pendingOrders",
                    color: "#F3CB87",
                    icon: "clock",
                    rows: pendingOrders
                  },
                  {
                    label: "Low Stock Alerts",
                    count: lowStockAlertCount,
                    key: "lowStock",
                    color: "#F3CB87",
                    icon: "package",
                    rows: [...outOfStockProducts, ...lowStockProducts]
                  }
                ].map((alert) => (

                  <button
                    type="button"
                    key={alert.key}
                    className={`operator-alert-card ${
                      openAlert === alert.key ? "selected-alert" : ""
                    }`}
                    onClick={() => {
                      setAlertPage(1);
                      setOpenAlert(
                        openAlert === alert.key ? null : alert.key
                      );
                    }}
                  >

                    <div className="operator-alert-card-top">

                      <svg
                        width="28"
                        height="28"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke={alert.color}
                        strokeWidth="1.7"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >

                        {alert.icon === "truck" && (
                          <>
                            <rect x="1" y="4" width="14" height="12" rx="2"/>
                            <path d="M15 8h4l4 4v4h-8"/>
                            <circle cx="5.5" cy="18" r="2.5"/>
                            <circle cx="18.5" cy="18" r="2.5"/>
                          </>
                        )}

                        {alert.icon === "clipboard" && (
                          <>
                            <rect x="5" y="4" width="14" height="18" rx="2"/>
                            <rect x="9" y="2" width="6" height="4" rx="1"/>
                            <path d="m9 11 6 6m0-6-6 6"/>
                          </>
                        )}

                        {alert.icon === "clock" && (
                          <>
                            <circle cx="12" cy="12" r="9"/>
                            <path d="M12 7v5l4 2"/>
                          </>
                        )}

                        {alert.icon === "package" && (
                          <>
                            <path d="m3 7 9-5 9 5v10l-9 5-9-5z"/>
                            <path d="m3 7 9 5 9-5M12 12v10"/>
                            <path d="m7.5 4.5 9 5"/>
                          </>
                        )}

                      </svg>

                      <span>
                        {openAlert === alert.key ? "−" : "↗"}
                      </span>

                    </div>

                    <h2>{alert.count}</h2>
                    <p>{alert.label}</p>

                  </button>
                ))}

              </div>
            </div>


           {!openAlert && (
              <>

            {/* DASHBOARD VISUAL CHARTS */}
            <div className="operator-visual-grid">

              {/* ORDER PROCESSING FLOW */}
              <div className="operator-visual-panel">

                <h3>Order Processing Flow</h3>

                <ResponsiveContainer width="100%" height={300}>

                  <BarChart
                    layout="vertical"
                    data={[
                      { name: "New Orders", count: newOrders.length },
                      { name: "Processing", count: processingCount },
                      { name: "Preparing", count: preparingCount },
                      { name: "Prepared", count: preparedCount },
                      { name: "Waiting QC", count: waitingQCCount },
                      { name: "Ready for Delivery", count: readyDeliveryCount },
                      { name: "Out for Delivery", count: outForDeliveryCount },
                      { name: "Delivered", count: deliveredCount }
                    ]}
                    margin={{ top: 10, right: 35, bottom: 5, left: 10 }}
                  >

                    <XAxis
                      type="number"
                      allowDecimals={false}
                      hide
                    />

                    <YAxis
                      type="category"
                      dataKey="name"
                      width={145}
                      tick={{ fontSize: 12, fill: "#39212E" }}
                      axisLine={false}
                      tickLine={false}
                    />

                    <Tooltip
                      cursor={{ fill: "#F4EAF0" }}
                    />

                    <Bar
                      dataKey="count"
                      name="Orders"
                      fill="#75465D"
                      radius={[0, 5, 5, 0]}
                      barSize={19}
                      minPointSize={1}
                      label={{
                        position: "right",
                        fill: "#39212E",
                        fontSize: 12
                      }}
                      background={{
                        fill: "#E5D5DD",
                        radius: 5
                      }}
                    />

                  </BarChart>

                </ResponsiveContainer>

              </div>


              {/* INVENTORY HEALTH */}
              <div
                className="operator-visual-panel operator-inventory-clickable"
                onClick={() => {
                  setFromDashboard(true);
                  setActivePage("inventory");
                }}
              >

                <h3>Inventory Health</h3>

                <div className="operator-inventory-donut">

                  <ResponsiveContainer width="100%" height={215}>

                    <PieChart>

                      <Pie
                        data={[
                          { name: "Stable", value: stableStockCount },
                          { name: "Low Stock", value: lowOnlyStockCount },
                          {
                            name: "Critical / Out of Stock",
                            value: criticalStockCount + outOfStockCount
                          }
                        ]}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={65}
                        outerRadius={91}
                        stroke="none"
                      >

                        <Cell fill="#609C84"/>
                        <Cell fill="#D9A64D"/>
                        <Cell fill="#D65365"/>

                      </Pie>

                      <Tooltip/>

                    </PieChart>

                  </ResponsiveContainer>

                  <div className="operator-donut-center">
                    <h2>{totalProducts}</h2>
                    <span>Total Products</span>
                  </div>

                </div>

                <div className="operator-inventory-legend">

                  {[
                    {
                      label: "Stable",
                      count: stableStockCount,
                      color: "#609C84"
                    },
                    {
                      label: "Low Stock",
                      count: lowOnlyStockCount,
                      color: "#D9A64D"
                    },
                    {
                      label: "Critical / Out of Stock",
                      count: criticalStockCount + outOfStockCount,
                      color: "#D65365"
                    }
                  ].map((item) => (

                    <div
                      className="operator-legend-row"
                      key={item.label}
                    >

                      <span
                        className="operator-legend-dot"
                        style={{ background: item.color }}
                      />

                      <span>{item.label}</span>

                      <strong>{item.count}</strong>

                    </div>

                  ))}

                </div>

              </div>

            </div>


            {/* DELIVERY OVERVIEW */}
            <div className="operator-visual-panel operator-delivery-overview">

              <div className="operator-delivery-heading">

              <h3>Delivery Overview</h3>

              <button
                className="operator-details-btn"
                onClick={() => {
                  setFromDashboard(true);
                  setActivePage("delivery");
                }}
              >
                Details
              </button>

            </div>

              <div className="operator-delivery-bar">

                {[
                  {
                    label: "Delivered",
                    count: deliveredCount,
                    color: "#609C84"
                  },
                  {
                    label: "Delivery Issues",
                    count: deliveryProblemOrders.length,
                    color: "#C96B7D"
                  }
                ].map((item) => (

                  <div
                    key={item.label}
                    title={`${item.label}: ${item.count}`}
                    style={{
                      width: `${
                        item.count /
                        Math.max(
                          1,
                          deliveredCount + deliveryProblemOrders.length
                        ) * 100
                      }%`,
                      background: item.color
                    }}
                  >
                    {item.count > 0 && item.count}
                  </div>

                ))}

              </div>

              <div className="operator-delivery-legend">

                <span>
                  <i style={{ background: "#609C84" }}/>
                  Delivered ({deliveredCount})
                </span>

                <span>
                  <i style={{ background: "#C96B7D" }}/>
                  Delivery Issues ({deliveryProblemOrders.length})
                </span>

              </div>

            </div>

             </>
            )}

            {openAlert && (() => {

              const alertPages = {
                deliveryProblems: {
                  title: "Delivery Issues",
                  rows: deliveryProblemOrders
                },
                qcRejected: {
                  title: "QC Rejected",
                  rows: qcRejectedOrders
                },
                pendingOrders: {
                  title: "Pending Orders",
                  rows: pendingOrders
                },
                lowStock: {
                  title: "Low Stock Alerts",
                  rows: [...outOfStockProducts, ...lowStockProducts]
                }
              };

              const selectedAlert = alertPages[openAlert];

              if (!selectedAlert) return null;

              const isStock = openAlert === "lowStock";
              const totalAlertPages = Math.max(
                1,
                Math.ceil(selectedAlert.rows.length / alertRowsPerPage)
              );

              const currentAlertPage = Math.min(
                alertPage,
                totalAlertPages
              );

              const paginatedAlertRows = selectedAlert.rows.slice(
                (currentAlertPage - 1) * alertRowsPerPage,
                currentAlertPage * alertRowsPerPage
              );

              return (
                <div className="operator-alert-page">
                  <div className="operator-visual-panel">

                    <div className="operator-alert-table-wrapper">

                      <table className="operator-alert-page-table">

                        <thead>
                          <tr>
                            <th>
                              {isStock ? "Product Code" : "Order ID"}
                            </th>

                            <th>
                              {isStock ? "Product Name" : "Customer Name"}
                            </th>

                            <th>
                              {isStock ? "Available Stock" : "Status"}
                            </th>
                          </tr>
                        </thead>

                        <tbody>

                          {selectedAlert.rows.length === 0 ? (

                            <tr>
                              <td colSpan={3} style={{ textAlign: "center" }}>
                                No active alerts.
                              </td>
                            </tr>

                          ) : (

                            paginatedAlertRows.map((item, index) => (

                              <tr
                                key={
                                  item.id ||
                                  item.Order_ID ||
                                  item.Product_Code ||
                                  index
                                }
                              >

                                <td>
                                  {isStock
                                    ? item.Product_Code
                                    : item.Order_ID}
                                </td>

                                <td>
                                  {isStock
                                    ? item.Product_Name
                                    : item.Customer_Name || "-"}
                                </td>

                                <td>
                                  <span className="operator-alert-status">

                                    {isStock
                                      ? `${Number(item.Available_Stock || 0)} units`
                                      : openAlert === "qcRejected"
                                      ? "Rejected by QC"
                                      : openAlert === "pendingOrders"
                                      ? "Pending"
                                      : item.Delivery_Status}

                                  </span>
                                </td>

                              </tr>

                            ))

                          )}

                        </tbody>

                      </table>

                    </div>

                    <div className="operator-alert-pagination">

                    <span className="operator-alert-showing">
                      Showing {selectedAlert.rows.length === 0
                        ? 0
                        : (currentAlertPage - 1) * alertRowsPerPage + 1}
                      {" - "}
                      {Math.min(
                        currentAlertPage * alertRowsPerPage,
                        selectedAlert.rows.length
                      )}
                      {" of "}
                      {selectedAlert.rows.length}
                      {isStock ? " products" : " orders"}
                    </span>

                    <div className="operator-alert-page-controls">

                      <button
                        disabled={currentAlertPage === 1}
                        onClick={() => setAlertPage(currentAlertPage - 1)}
                      >
                        &lt;
                      </button>

                      <span>
                        {currentAlertPage} / {totalAlertPages}
                      </span>

                      <button
                        disabled={currentAlertPage >= totalAlertPages}
                        onClick={() => setAlertPage(currentAlertPage + 1)}
                      >
                        &gt;
                      </button>

                    </div>

                  </div>

                  </div>

                </div>
              );

            })()}

          </>
        )}
      



        {/* =========================
            NEW ORDERS
        ========================== */}

        {activePage === "newOrders" && (
          <>

            <div className="operator-topbar">

              <div>
                <h1>New Orders</h1>
              </div>


              <div className="operator-profile">
               {renderReportButton()}

                <div className="operator-profile-circle">
                  O
                </div>

                <div>
                  <strong>Operator</strong>
                  <p>operator001</p>
                </div>

              </div>

            </div>


            {/* SUMMARY */}

            <div className="operator-summary-grid operator-new-orders-summary">

              <div className="operator-card">
                <p>New Orders</p>

                <h2>
                  {newOrders.length}
                </h2>

                <span className="operator-pink">
                  Waiting to process
                </span>
              </div>


              <div className="operator-card">
                <p>Total Products</p>

                <h2>
                  {importedOrders.reduce(
                    (total, order) => total + order.items.length,
                    0
                  )}
                </h2>

                <span className="operator-green">
                  Imported products
                </span>
              </div>


              <div className="operator-card">
                <p>Total Items</p>

                <h2>
                  {importedOrders.reduce(
                    (orderTotal, order) =>
                      orderTotal +
                      order.items.reduce(
                        (itemTotal, item) =>
                          itemTotal + item.Quantity,
                        0
                      ),
                    0
                  )}
                </h2>

                <span className="operator-yellow">
                  Items received
                </span>
              </div>


              <div className="operator-card">
                <p>Imported File</p>

                <h2>
                  {importFileName ? "1" : "0"}
                </h2>

                <span className="operator-red">
                  {importFileName
                    ? "File imported"
                    : "No file imported"}
                </span>
              </div>

            </div>


            {/* NEW ORDER TABLE */}

              <div className="operator-section-header">

                <div>
                  <h3>Incoming Orders</h3>

                  <p className="operator-section-subtitle">
                  </p>
                </div>


                <div className="operator-import-area">

                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    id="order-file-input"
                    style={{ display: "none" }}
                    onChange={(e) => {

                      const file = e.target.files[0];

                      if (!file) return;

                      setImportFileName(file.name);
                      localStorage.setItem("lastImportedFile", file.name);

                      const reader = new FileReader();


                      
                      reader.onload = async (event) => {
                        try {
                          const data = new Uint8Array(event.target.result);
                          const workbook = XLSX.read(data, { type: "array" });
                          const worksheet = workbook.Sheets[workbook.SheetNames[0]];

                          const jsonData = XLSX.utils.sheet_to_json(worksheet, {
                            defval: "",
                          });

                          // Kenal pasti fail Excel berdasarkan kandungannya
                          const fileHashBuffer = await crypto.subtle.digest(
                            "SHA-256",
                            data
                          );

                          const fileHash = Array.from(
                            new Uint8Array(fileHashBuffer)
                          )
                            .map((byte) => byte.toString(16).padStart(2, "0"))
                            .join("");

                          if (jsonData.length === 0) {
                            alert("Excel file is empty.");
                            return;
                          }

                          // Group existing Order IDs. Blank IDs are separate orders.
                          const groupedMap = new Map();

                          jsonData.forEach((row, index) => {
                            const existingId = String(row.Order_ID ?? "").trim();

                            
                            const normalize = (value) =>
                              String(value ?? "")
                                .trim()
                                .replace(/\s+/g, " ")
                                .toLowerCase();

                            const groupKey = existingId
                              ? `EXISTING:${existingId}`
                              : `AUTO:${[
                                  row.Customer_Name,
                                  row.Order_Date,
                                  row.Order_Time,
                                  row.Address
                                ].map(normalize).join("|")}`;


                            if (!groupedMap.has(groupKey)) {
                              groupedMap.set(groupKey, {
                                Order_ID: existingId,
                                Customer_Name: row.Customer_Name || "",
                                Phone_Number: row.Phone_Number || "",
                                Address: row.Address || "",
                                Order_Date: row.Order_Date,
                                Order_Time: row.Order_Time || "",
                                Platform: row.Platform || "",
                                items: [],
                              });
                            }

                            groupedMap.get(groupKey).items.push({
                              Product_Code: row.Product_Code || "",
                              Product_Name: row.Product_Name || "",
                              Quantity: Number(row.Quantity) || 0,
                            });
                          });

                          const groupedOrders = Array.from(groupedMap.values());
                          console.log("Excel rows:", jsonData.length);
                          console.log("Grouped orders:", groupedOrders.length);
                          console.log("Excel rows:", jsonData.length);
                          console.log("Grouped orders:", groupedOrders.length);

                          const confirmImport = window.confirm(
                            `Excel Rows: ${jsonData.length}\n` +
                            `Grouped Orders: ${groupedOrders.length}\n\n` +
                            `Click OK to import, or Cancel to preview only.`
                          );

                          if (!confirmImport) {
                            console.log("Preview only. No orders imported.");
                            return;
                          }

                          const ordersSnapshot = await getDocs(collection(db, "orders"));
                          let maxOrderNumber = 0;

                          const updateMax = (id) => {
                            const match = /^ORD(\d+)$/i.exec(String(id || ""));
                            if (match) {
                              maxOrderNumber = Math.max(
                                maxOrderNumber,
                                Number(match[1])
                              );
                            }
                          };

                          ordersSnapshot.forEach((snapshot) => {
                            updateMax(snapshot.id);
                            updateMax(snapshot.data().Order_ID);
                          });

                          groupedOrders.forEach((order) => updateMax(order.Order_ID));

                          const counterRef = doc(db, "system_counters", "order_id");

                          let importedCount = 0;
                          let skippedCount = 0;

                          // Import orders with supplied IDs first.
                          const orderedImports = [
                            ...groupedOrders.filter((order) => order.Order_ID),
                            ...groupedOrders.filter((order) => !order.Order_ID),
                          ];

                          for (const [importIndex, order] of orderedImports.entries()) {
                            const result = await runTransaction(db, async (transaction) => {
                              if (order.Order_ID) {
                                const orderRef = doc(db, "orders", order.Order_ID);
                                const existing = await transaction.get(orderRef);

                                if (existing.exists()) return null;

                                transaction.set(orderRef, {
                                  ...order,
                                  Order_Date: formatExcelDate(order.Order_Date),
                                  Order_Status: "New Order",
                                  QC_Status: "Not Started",
                                });

                                return order.Order_ID;
                              }

                              // Semak sama ada order daripada fail ini pernah diimport
                              const importRef = doc(
                                db,
                                "order_import_keys",
                                `${fileHash}_${importIndex}`
                              );

                              const importedSnap = await transaction.get(importRef);

                              if (importedSnap.exists()) {
                                return null;
                              }

                              const counterSnapshot = await transaction.get(counterRef);

                              const previousNumber = counterSnapshot.exists()
                                ? Number(counterSnapshot.data().lastNumber || 0)
                                : 0;

                              let nextNumber =
                                Math.max(previousNumber, maxOrderNumber) + 1;

                              let newOrderRef = null;
                              let generatedId = "";

                              for (let attempt = 0; attempt < 1000; attempt++) {
                                const candidate = `ORD${String(nextNumber).padStart(4, "0")}`;
                                const candidateRef = doc(db, "orders", candidate);

                                const candidateSnap = await transaction.get(candidateRef);

                                if (!candidateSnap.exists()) {
                                  newOrderRef = candidateRef;
                                  generatedId = candidate;
                                  break;
                                }

                                nextNumber++;
                              }

                              if (!newOrderRef) {
                                throw new Error("Unable to generate a unique Order ID.");
                              }

                              transaction.set(counterRef, { lastNumber: nextNumber });

                              // Simpan rekod supaya order tidak diimport dua kali
                              transaction.set(importRef, {
                                Order_ID: generatedId,
                                File_Hash: fileHash,
                                Import_Index: importIndex,
                                Imported_At: new Date().toISOString(),
                              });

                              transaction.set(newOrderRef, {
                                ...order,
                                Order_ID: generatedId,
                                Order_Date: formatExcelDate(order.Order_Date),
                                Order_Status: "New Order",
                                QC_Status: "Not Started",
                              });

                              return generatedId;
                            });

                            if (result) {
                              importedCount++;
                              updateMax(result);
                            } else {
                              skippedCount++;
                            }
                          }

                          alert(
                            `Import completed!\n` +
                            `New orders: ${importedCount}\n` +
                            `Existing orders skipped: ${skippedCount}`
                          );

                        } catch (error) {
                          console.error("Excel import error:", error);
                          alert("Import failed. Check console for details.");
                        }
                      };



                      reader.readAsArrayBuffer(
                        file
                      );

                    }}
                  />


                  <label
                    htmlFor="order-file-input"
                    className="operator-import-btn"
                  >
                    Import Orders
                  </label>

                </div>

              </div>


              {/* SELECTED FILE */}

              {importFileName && (

                <div className="operator-import-file">

                  Selected file: {importFileName}

                </div>

              )}


              {/* FILTER */}

              <div className="operator-new-order-filters">

                <input
                  type="text"
                  placeholder="Search Order ID or Customer..."
                  value={newOrderSearch}
                  onChange={(e) => setNewOrderSearch(e.target.value)}
                />


                <select
                  value={platformFilter}
                  onChange={(e) => setPlatformFilter(e.target.value)}
                >
                  <option value="All">All Platforms</option>
                  <option value="Shopee">Shopee</option>
                  <option value="TikTok">TikTok</option>
                  <option value="Website">Website</option>
                </select>

                  </div>

                  {/* TABLE */}

                  <div className="operator-panel operator-new-orders-table">
                <table>

                <thead>

                  <tr>
                    <th>No.</th>
                    <th>Order Date</th>
                    <th>Order Time</th>
                    <th>Order ID</th>
                    <th>Customer</th>
                    <th>Products</th>
                    <th>Total Items</th>
                    <th>Platform</th>
                    <th>Order Status</th>
                    <th>Action</th>

                  </tr>

                </thead>


                <tbody>

                  {filteredNewOrders.length > 0 ? (
                    [...filteredNewOrders]
                      .sort((a, b) => {
                        const dateA = new Date(
                          `${formatExcelDate(a.Order_Date)} ${a.Order_Time || "00:00"}`
                        );

                        const dateB = new Date(
                          `${formatExcelDate(b.Order_Date)} ${b.Order_Time || "00:00"}`
                        );

                        return dateA - dateB;
                        })
                        .slice(
                          (currentNewOrderPage - 1) * newOrderRowsPerPage,
                          currentNewOrderPage * newOrderRowsPerPage
                        )
                        .map((order, index) => {

                        const totalItems =
                          order.items.reduce(

                            (total, item) =>
                              total +
                              item.Quantity,

                            0

                          );


                        return (

                          <tr
                            key={order.Order_ID}
                          >

                            <td>
                              {(currentNewOrderPage - 1) * newOrderRowsPerPage + index + 1}
                            </td>

                            <td>
                              {formatExcelDate(order.Order_Date)}
                            </td>

                            <td>
                              {order.Order_Time || "-"}
                            </td>

                            <td>
                              {order.Order_ID}
                            </td>

                            <td>
                              {order.Customer_Name || "-"}
                            </td>

                            <td>
                              {order.items
                                .map((item) => item.Product_Name)
                                .join(", ")}
                            </td>

                            <td>
                              {totalItems}
                            </td>


                            <td>
                              {order.Platform ||
                                "-"}
                            </td>


                            <td>

                              <span className="operator-status operator-pink-status">

                                New Order

                              </span>

                            </td>


                            <td>

                              <button

                                className="operator-action-btn"

                                onClick={() =>
                                  setSelectedOrder(
                                    order
                                  )
                                }

                              >

                                View

                              </button>

                            </td>

                          </tr>

                        );

                      }
                    )

                  ) : (

                    <tr>

                      <td
                        colSpan="10"
                        style={{
                          textAlign: "center",
                        }}
                      >

                        No orders imported yet.

                      </td>

                    </tr>

                  )}

                </tbody>

              </table>

            <div className="operator-alert-pagination">

              <span className="operator-alert-showing">
                Showing {filteredNewOrders.length === 0
                  ? 0
                  : (currentNewOrderPage - 1) * newOrderRowsPerPage + 1}
                {" - "}
                {Math.min(
                  currentNewOrderPage * newOrderRowsPerPage,
                  filteredNewOrders.length
                )} of {filteredNewOrders.length} orders
              </span>

              <div className="operator-alert-page-controls">

                <button
                  disabled={currentNewOrderPage === 1}
                  onClick={() => setNewOrderPage(currentNewOrderPage - 1)}
                >
                  &lt;
                </button>

                <span>
                  {currentNewOrderPage} / {totalNewOrderPages}
                </span>

                <button
                  disabled={currentNewOrderPage === totalNewOrderPages}
                  onClick={() => setNewOrderPage(currentNewOrderPage + 1)}
                >
                  &gt;
                </button>

              </div>

            </div>

            </div>


    {/* =========================
        ORDER DETAILS MODAL
    ========================== */}

    {selectedOrder && (

      <div className="operator-modal-overlay">


        <div className="operator-modal">


          {/* MODAL HEADER */}

          <div className="operator-modal-header">

            <h3>
              Order Details
            </h3>


            <button

              className="operator-modal-close"

              onClick={() =>
                setSelectedOrder(null)
              }

            >

              ×

            </button>

          </div>


          {/* CUSTOMER INFORMATION */}

          <div className="operator-modal-info">

            <p>
              <strong>
                Order ID:
              </strong>{" "}

              {selectedOrder.Order_ID}
            </p>


            <p>
              <strong>
                Customer:
              </strong>{" "}

              {selectedOrder.Customer_Name ||
                "-"}
            </p>


            <p>
              <strong>
                Phone:
              </strong>{" "}

              {selectedOrder.Phone_Number ||
                "-"}
            </p>


            <p>
              <strong>
                Platform:
              </strong>{" "}

              {selectedOrder.Platform ||
                "-"}
            </p>


            <p>
              <strong>
                Date:
              </strong>{" "}

              {formatExcelDate(selectedOrder.Order_Date)}
            </p>


            <p>
              <strong>
                Time:
              </strong>{" "}

              {selectedOrder.Order_Time ||
                "-"}
            </p>

          </div>


          {/* ADDRESS */}

          <div className="operator-modal-address">

            <p>
              <strong>
                Delivery Address:
              </strong>
            </p>

            <p>
              {selectedOrder.Address || "-"}
            </p>

          </div>


          {selectedOrder.Order_Status === "Rejected by QC" && (
            <div className="operator-qc-reject-box">
              <strong>QC Rejection Reason</strong>
              <p>{selectedOrder.QC_Reject_Note || "-"}</p>
            </div>
          )}


{/* ORDER ITEMS */}


          {/* ORDER ITEMS */}

          <h4>
            Order Items
          </h4>


          <table className="operator-modal-table">

            <thead>

              <tr>

                <th>
                  Product Code
                </th>

                <th>
                  Product
                </th>

                <th>
                  Qty
                </th>

              </tr>

            </thead>


            <tbody>

              {selectedOrder.items?.map(
                (item, index) => (

                  <tr key={index}>

                    <td>
                      {item.Product_Code ||
                        "-"}
                    </td>

                    <td>
                      {item.Product_Name ||
                        "-"}
                    </td>

                    <td>
                      {item.Quantity}
                    </td>

                  </tr>

                )
              )}

            </tbody>

          </table>


          {/* MODAL FOOTER */}

          <div className="operator-modal-footer">

            <strong>

              Total Items:{" "}

              {selectedOrder.items?.reduce(

                (total, item) =>
                  total +
                  item.Quantity,

                0

              )}

            </strong>


            <div className="operator-modal-actions">

              <button

                className="operator-modal-cancel"

                onClick={() =>
                  setSelectedOrder(null)
                }

              >

                Close

              </button>


              {selectedOrder.Order_Status !== "Rejected by QC" && (
                <button
                  className="operator-action-btn"
                  onClick={() => handleProcessOrder(selectedOrder)}
                >
                  Process Order
                </button>
              )}

              {selectedOrder.Order_Status === "Rejected by QC" && (
                <button
                  className="operator-action-btn"
                  onClick={() => handleSendBackToQC(selectedOrder)}
                >
                  Send Back to QC
                </button>
              )}

            </div>

          </div>


        </div>

      </div>

    )}

  </>
)}

        {/* =========================
            ORDER PROCESSING
        ========================== */}

        {activePage === "processing" && (
        <>
            <div className="operator-topbar">

            <div>
                <h1>Order Processing</h1>
            </div>


            <div className="operator-profile">
              {renderReportButton()}

                <div className="operator-profile-circle">
                O
                </div>

                <div>
                <strong>Operator</strong>
                <p>operator001</p>
                </div>

            </div>

            </div>


            {/* SUMMARY */}

            <div className="operator-summary-grid operator-processing-summary">

              {[
                {
                  label: "Processing",
                  count: processingCount,
                  status: "Processing",
                  subtitle: "In progress",
                  color: "operator-blue"
                },
                {
                  label: "Preparing",
                  count: preparingCount,
                  status: "Preparing",
                  subtitle: "Being prepared",
                  color: "operator-yellow"
                },
                {
                  label: "Prepared",
                  count: preparedCount,
                  status: "Prepared",
                  subtitle: "Ready for QC",
                  color: "operator-green"
                },
                {
                  label: "On Hold",
                  count: holdCount,
                  status: "Hold",
                  subtitle: "Requires attention",
                  color: "operator-red"
                },
                {
                  label: "Rejected by QC",
                  count: rejectedByQCCount,
                  status: "Rejected by QC",
                  subtitle: "Requires recheck",
                  color: "operator-red"
                }
              ].map((card) => (
                <button
                  type="button"
                  key={card.status}
                  className={`operator-card ${
                    processingStatusFilter === card.status
                      ? "processing-card-active"
                      : ""
                  }`}
                  onClick={() =>
                    setProcessingStatusFilter(
                      processingStatusFilter === card.status
                        ? "All"
                        : card.status
                    )
                  }
                >
                  <p>{card.label}</p>
                  <h2>{card.count}</h2>
                  <span className={card.color}>
                    {card.subtitle}
                  </span>
                </button>
              ))}

            </div>


            {/* PROCESSING TABLE */}

            <div className="operator-section-header">

                <div>
                <h3>Active Order Processing</h3>

                <p className="operator-section-subtitle">
                </p>
                </div>

            </div>


            <div className="operator-processing-filters">

                <input
                  type="text"
                  placeholder="Search Order ID or Customer..."
                  value={processingSearch}
                  onChange={(e) => setProcessingSearch(e.target.value)}
                />


                <select
                  value={processingStatusFilter}
                  onChange={(e) => setProcessingStatusFilter(e.target.value)}
                >
                  <option value="All">All Processing Status</option>
                  <option value="Processing">Processing</option>
                  <option value="Preparing">Preparing</option>
                  <option value="Prepared">Prepared</option>
                  <option value="Hold">Hold</option>
                  <option value="Waiting QC">Waiting QC</option>
                  <option value="Rejected by QC">Rejected by QC</option>
                </select>

            </div>


            <div className="operator-panel operator-processing-panel">
             <table className="operator-processing-table">

                <thead>

                <tr>
                    <th>Order ID</th>
                    <th>Customer</th>
                    <th>Product</th>
                    <th>Qty</th>
                    <th>Processed At</th>
                    <th>Stock Status</th>
                    <th>Processing Status</th>
                    <th>QC Rejected At</th>
                    <th>Action</th>
                </tr>

                </thead>


                <tbody>

                  {filteredProcessingOrders.length > 0 ? (
                    [...filteredProcessingOrders]
                      .slice(
                        (currentProcessingPage - 1) * processingRowsPerPage,
                        currentProcessingPage * processingRowsPerPage
                      )
                      .map((order) => {

                        const itemStockStatus = (order.items || []).map((item) => {
                          const inventoryItem = inventoryData.find((stock) => {
                            const stockCode = String(stock.Product_Code || "")
                              .trim()
                              .toUpperCase();

                            const stockName = String(stock.Product_Name || "")
                              .trim()
                              .toUpperCase();

                            const orderCode = String(item.Product_Code || "")
                              .trim()
                              .toUpperCase();

                            const orderName = String(item.Product_Name || "")
                              .trim()
                              .toUpperCase();

                            return (
                              stockCode === orderCode ||
                              stockName === orderName
                            );
                          });

                          const available = Number(
                            inventoryItem?.Available_Stock || 0
                          );

                          const qty = Number(item.Quantity || 0);

                          let status = "Available";

                          if (!inventoryItem || available <= 0) {
                            status = "Out of Stock";
                          } else if (available < qty) {
                            status = "Insufficient";
                          }

                          return {
                            ...item,
                            available,
                            status,
                          };
                        });

                      const processedDate = order.Processed_At
                        ? new Date(order.Processed_At)
                        : null;

                      return (
                        <tr key={order.Order_ID}>

                          <td>{order.Order_ID}</td>

                          <td>
                            {order.Customer_Name || "-"}
                          </td>

                          <td>
                            {(order.items || []).map((item, index) => (
                              <div
                                key={index}
                                style={{ marginBottom: "8px" }}
                              >
                                {item.Product_Name || "-"}
                              </div>
                            ))}
                          </td>      

                          <td>
                            {(order.items || []).map((item, index) => (
                              <div
                                key={index}
                                style={{ marginBottom: "8px" }}
                              >
                                {item.Quantity || 0}
                              </div>
                            ))}
                          </td>

                          <td>
                            {processedDate ? (
                              <>
                                {processedDate.toLocaleDateString("en-GB")}
                                <div>
                                  {processedDate.toLocaleTimeString("en-GB", {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                    hour12: true,
                                  })}
                                </div>
                              </>
                            ) : (
                              "-"
                            )}
                          </td>

                          <td>
                            {itemStockStatus.map((item, index) => (
                              <div
                                key={index}
                                style={{ marginBottom: "8px" }}
                              >
                                <span
                                  className={
                                    item.status === "Available"
                                      ? "operator-status operator-green-status"
                                      : "operator-status operator-red-status"
                                  }
                                >
                                  {item.status === "Available"
                                    ? `Available (${item.available})`
                                    : item.status === "Out of Stock"
                                    ? "Out of Stock"
                                    : `Insufficient (${item.available})`}
                                </span>
                              </div>
                            ))}
                          </td>

                          <td style={{ textAlign: "center" }}>
                            <span
                              className={
                                order.Order_Status === "Rejected by QC"
                                  ? "operator-status operator-red-status"
                                  : order.Order_Status === "Prepared"
                                  ? "operator-status operator-green-status"
                                  : order.Order_Status === "Waiting QC"
                                  ? "operator-status operator-yellow-status"
                                  : "operator-status operator-blue-status"
                              }
                            >
                              {order.Order_Status === "Waiting QC" &&
                              order.QC_Status === "Recheck"
                                ? "Recheck Sent to QC"
                                : order.Order_Status}
                            </span>
                          </td>

                          <td>
                            {order.QC_Rejected_At &&
                            order.Order_Status === "Rejected by QC" ? (
                              <>
                                {new Date(order.QC_Rejected_At).toLocaleDateString("en-GB")}
                                <div>
                                  {new Date(order.QC_Rejected_At).toLocaleTimeString("en-GB", {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                    hour12: true,
                                  })}
                                </div>
                              </>
                            ) : (
                              "-"
                            )}
                          </td>

                         <td>
                            {order.Order_Status === "Processing" && (
                              <button
                                className="operator-action-btn"
                                onClick={() => handleStartPreparing(order)}
                                disabled={order.Stock_Status !== "Reserved"}
                              >
                                Start Preparing
                              </button>
                            )}

                            {order.Order_Status === "Preparing" && (
                              <button
                                className="operator-action-btn"
                                onClick={() => handleMarkPrepared(order)}
                              >
                                Mark Prepared
                              </button>
                            )}

                            {order.Order_Status === "Prepared" && (
                              <button
                                className="operator-action-btn"
                                onClick={() => handleSendToQC(order)}
                              >
                                Send to QC
                              </button>
                            )}

                            {order.Order_Status === "Waiting QC" && (
                              <button
                                className="operator-action-btn"
                                disabled
                                style={{
                                  backgroundColor: "#d1d5db",
                                  color: "#6b7280",
                                  cursor: "not-allowed",
                                }}
                              >
                                {order.QC_Status === "Recheck"
                                  ? "Recheck Sent"
                                  : "Sent to QC"}
                              </button>
                            )}

                            {order.Order_Status === "Rejected by QC" && (
                              <button
                                className="operator-action-btn"
                                onClick={() => {
                                  setSelectedRejectedOrder(order);
                                  setCorrectionNote("");
                                  setCorrectionCompleted(false);
                                }}
                              >
                                View Details
                              </button>
                            )}

                          </td>

                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td
                        colSpan="8"
                        style={{ textAlign: "center" }}
                      >
                        No orders currently being processed.
                      </td>
                    </tr>
                  )}
                </tbody>

            </table>

        <div className="operator-alert-pagination">

          <span className="operator-alert-showing">
            Showing {filteredProcessingOrders.length === 0
              ? 0
              : (currentProcessingPage - 1) * processingRowsPerPage + 1}
            {" - "}
            {Math.min(
              currentProcessingPage * processingRowsPerPage,
              filteredProcessingOrders.length
            )} of {filteredProcessingOrders.length} orders
          </span>

          <div className="operator-alert-page-controls">

            <button
              disabled={currentProcessingPage === 1}
              onClick={() =>
                setProcessingPage(currentProcessingPage - 1)
              }
            >
              &lt;
            </button>

            <span>
              {currentProcessingPage} / {totalProcessingPages}
            </span>

            <button
              disabled={currentProcessingPage === totalProcessingPages}
              onClick={() =>
                setProcessingPage(currentProcessingPage + 1)
              }
            >
              &gt;
            </button>

          </div>

        </div>

        </div>
        </>
        )}

        {/* ORDER REJECTION DETAILS MODAL */}

        {selectedRejectedOrder && (
          <div className="operator-modal-overlay">
            <div className="operator-modal">

              <div className="operator-modal-header">
                <h3>Order Rejection Details</h3>

                <button
                  className="operator-modal-close"
                  onClick={() => setSelectedRejectedOrder(null)}
                >
                  ×
                </button>
              </div>

              <div className="operator-modal-info">
                <p>
                  <strong>Order ID:</strong>{" "}
                  {selectedRejectedOrder.Order_ID}
                </p>

                <p>
                  <strong>Customer:</strong>{" "}
                  {selectedRejectedOrder.Customer_Name || "-"}
                </p>

                <p>
                  <strong>QC Status:</strong> Rejected by QC
                </p>

                <p>
                  <strong>Rejected At:</strong>{" "}
                  {selectedRejectedOrder.QC_Rejected_At
                    ? new Date(
                        selectedRejectedOrder.QC_Rejected_At
                      ).toLocaleString("en-GB")
                    : "-"}
                </p>
              </div>

              <h4>Products in Order</h4>

              <div className="operator-rejection-products">
                {(selectedRejectedOrder.items || []).map((item, index) => (
                  <div key={index} className="operator-rejection-product-row">
                    <span>{item.Product_Name || "-"}</span>
                    <strong>{item.Quantity || 0}</strong>
                  </div>
                ))}
              </div>

              
              <h4>Products Rejected by QC</h4>

              <div className="operator-rejection-products">
                {(selectedRejectedOrder.QC_Rejected_Products || []).length > 0 ? (
                  selectedRejectedOrder.QC_Rejected_Products.map((product, index) => {
                    const inspection = (
                      selectedRejectedOrder.QC_Product_Inspections || []
                    ).find(
                      (item) => item.productName === product.Product_Name
                    );

                    const checklist = inspection?.checklist;
                    const reasons = [];

                    if (checklist) {
                      if (checklist.correctProduct === false)
                        reasons.push("Wrong Product");

                      if (checklist.correctQuantity === false)
                        reasons.push("Quantity Mismatch");

                      if (checklist.productConditionGood === false)
                        reasons.push("Product Damaged");

                      if (checklist.packagingGood === false)
                        reasons.push("Damaged Packaging");

                      if (checklist.expiryDateValid === false)
                        reasons.push("Expiry Issue");
                    }

                    const rejectionReason =
                      reasons.length > 0
                        ? reasons.join(", ")
                        : (product.Rejection_Reasons || []).join(", ") ||
                          "No specific reason recorded";

                    return (
                      <div
                        key={index}
                        style={{
                          backgroundColor: "#fff0f3",
                          borderLeft: "4px solid #dc3545",
                          padding: "14px",
                          borderRadius: "8px",
                          marginBottom: "10px",
                          width: "100%",
                          boxSizing: "border-box",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "flex-start",
                            gap: "16px",
                          }}
                        >
                          <strong style={{ flex: 1 }}>
                            {product.Product_Name || "-"}
                          </strong>

                          <strong
                            style={{
                              color: "#dc3545",
                              whiteSpace: "nowrap",
                            }}
                          >
                            Qty: {product.Quantity || 0} — Rejected
                          </strong>
                        </div>

                        <div
                          style={{
                            display: "flex",
                            alignItems: "baseline",
                            gap: "8px",
                            marginTop: "12px",
                          }}
                        >
                          <strong style={{ flexShrink: 0 }}>
                            Rejection Reason:
                          </strong>

                          <span style={{ color: "#dc3545", flex: 1 }}>
                            {rejectionReason}
                          </span>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p>No product-specific rejection details recorded.</p>
                )}
              </div>


              <h4>QC Inspection Checklist</h4>

              {(selectedRejectedOrder.QC_Product_Inspections || []).length > 0 ? (
                selectedRejectedOrder.QC_Product_Inspections.map((product, index) => (
                  <div key={index} style={{ marginBottom: "20px" }}>

                    <h4>
                      {product.productName || "Unknown Product"} —{" "}
                      {product.result}
                    </h4>

                    <div className="operator-rejection-checklist">
                      {[
                        ["Correct Product", "correctProduct"],
                        ["Correct Quantity", "correctQuantity"],
                        ["Product Condition Good", "productConditionGood"],
                        ["Packaging Good", "packagingGood"],
                        ["Expiry Date Valid", "expiryDateValid"],
                      ].map(([label, key]) => (
                        <div key={key}>
                          <span>{label}</span>

                          <strong
                            style={{
                              color: product.checklist?.[key]
                                ? "green"
                                : "red",
                            }}
                          >
                            {product.checklist?.[key]
                              ? "Passed"
                              : "Failed"}
                          </strong>
                        </div>
                      ))}
                    </div>

                  </div>
                ))
              ) : (
                <p>No product-specific inspection checklist recorded.</p>
              )}

              <h4>Operator Correction</h4>

              <textarea
                value={correctionNote}
                onChange={(e) => setCorrectionNote(e.target.value)}
                placeholder="Describe the corrections made to this order..."
                rows={4}
                style={{ width: "100%", padding: "12px" }}
              />

              <label className="operator-correction-confirm">
                <input
                  type="checkbox"
                  checked={correctionCompleted}
                  onChange={(e) => setCorrectionCompleted(e.target.checked)}
                />

                <span>
                  I confirm that the order corrections have been completed.
                </span>
              </label>

              <div className="operator-recheck-actions">

                <button
                  className="operator-recheck-close-btn"
                  onClick={() => setSelectedRejectedOrder(null)}
                >
                  Close
                </button>

                <button
                  className="operator-recheck-send-btn"
                  onClick={handleSendForRecheck}
                  disabled={
                    !correctionCompleted ||
                    !correctionNote.trim() ||
                    sendingForRecheck
                  }
                >
                  Send for Recheck
                </button>

              </div>

            </div>
          </div>
        )}

        {/* =========================
            INVENTORY
        ========================== */}

        {activePage === "inventory" && (
        <>

          {fromDashboard && (
            <button
              className="operator-back-dashboard-btn"
              onClick={() => {
                setFromDashboard(false);
                setOpenAlert(null);
                setActivePage("dashboard");
              }}
            >
              ←
            </button>
          )}

        {selectedStockItem && (
          <div className="operator-modal-overlay">
            <div className="operator-modal">

              <div className="operator-modal-header">
                <h3>Add Stock</h3>

                <button
                  className="operator-modal-close"
                  onClick={() => {
                    setSelectedStockItem(null);
                    setAddStockQty("");
                  }}
                >
                  ×
                </button>
              </div>

              <div className="operator-modal-info">
                <p>
                  <strong>Product:</strong>{" "}
                  {selectedStockItem.Product_Name}
                </p>

                <p>
                  <strong>Product ID:</strong>{" "}
                  {selectedStockItem.Product_Code}
                </p>

                <p>
                  <strong>Current Stock:</strong>{" "}
                  {selectedStockItem.Current_Stock || 0}
                </p>

                <p>
                  <strong>Available Stock:</strong>{" "}
                  {selectedStockItem.Available_Stock || 0}
                </p>
              </div>

              <div style={{ marginTop: "20px" }}>
                <label>
                  <strong>Add Quantity</strong>
                </label>

                <input
                  type="number"
                  min="1"
                  value={addStockQty}
                  onChange={(e) => setAddStockQty(e.target.value)}
                  placeholder="Enter quantity"
                  style={{
                    width: "100%",
                    marginTop: "8px",
                    padding: "10px",
                  }}
                />
              </div>

              <div className="operator-modal-actions" style={{ marginTop: "20px" }}>
                <button
                  className="operator-modal-cancel"
                  onClick={() => {
                    setSelectedStockItem(null);
                    setAddStockQty("");
                  }}
                >
                  Cancel
                </button>

                <button
                  className="operator-action-btn"
                  onClick={handleAddStock}
                >
                  Add Stock
                </button>
              </div>

            </div>
          </div>
        )}
            <div className="operator-topbar">

            <div>
              <h1>Inventory</h1>
            </div>


            <div className="operator-profile">
  {renderReportButton()}

                <div className="operator-profile-circle">
                O
                </div>

                <div>
                <strong>Operator</strong>
                <p>operator001</p>
                </div>

            </div>

            </div>


            {/* INVENTORY TOP SECTION */}

            <div className="operator-summary-grid operator-processing-summary operator-inventory-summary">

              {[
                {
                  label: "Total Products",
                  count: totalProducts,
                  status: "All",
                  subtitle: "Active products",
                  color: "operator-pink"
                },
                {
                  label: "Available Stock",
                  count: totalAvailableStock,
                  status: "Available",
                  subtitle: "Ready for orders",
                  color: "operator-green"
                },
                {
                  label: "Low Stock",
                  count: lowStockCount,
                  status: "Low Stock",
                  subtitle: "Monitor closely",
                  color: "operator-yellow"
                },
                {
                  label: "Out of Stock",
                  count: outOfStockCount,
                  status: "Out of Stock",
                  subtitle: "Cannot process orders",
                  color: "operator-red"
                }
              ].map((card) => (
                <button
                  type="button"
                  key={card.status}
                  className={`operator-card ${
                    stockFilter === card.status
                      ? "processing-card-active"
                      : ""
                  }`}
                  onClick={() =>
                    setStockFilter(
                      stockFilter === card.status
                        ? "All"
                        : card.status
                    )
                  }
                >
                  <p>{card.label}</p>
                  <h2>{card.count}</h2>
                  <span className={card.color}>
                    {card.subtitle}
                  </span>
                </button>
              ))}

            </div>

                {/* INVENTORY TABLE */}

            <div className="operator-section-header">

              <div>
                <h3>Product Inventory</h3>
              </div>

              <div className="operator-import-area">

                <input
                  type="file"
                  accept=".xlsx,.xls"
                  id="stock-file-input"
                  style={{ display: "none" }}
                  onChange={async (e) => {
                    const file = e.target.files[0];

                    if (!file) return;

                    const reader = new FileReader();

                    
                    reader.onload = async (event) => {
                      try {
                        const data = new Uint8Array(event.target.result);
                        const workbook = XLSX.read(data, { type: "array" });
                        const worksheet = workbook.Sheets[workbook.SheetNames[0]];

                        const stockData = XLSX.utils.sheet_to_json(worksheet);

                        let addedCount = 0;
                        let skippedCount = 0;

                        for (const item of stockData) {
                          const productCode = String(item.Product_Code || "").trim();

                          if (!productCode) continue;

                          const productRef = doc(db, "inventory", productCode);

                          const added = await runTransaction(db, async (transaction) => {
                            const snapshot = await transaction.get(productRef);

                            if (snapshot.exists()) {
                              return false;
                            }

                            const currentStock = Number(item.Current_Stock ?? 0);
                            const reorderLevel = Number(item.Reorder_Level ?? 0);
                            const safetyStock = Number(item.Safety_Stock ?? 0);

                            if (
                              [currentStock, reorderLevel, safetyStock].some(
                                (value) => !Number.isSafeInteger(value) || value < 0
                              )
                            ) {
                              throw new Error("Invalid stock data.");
                            }

                            transaction.set(productRef, {
                              Product_Code: productCode,
                              Product_Name: item.Product_Name || "",
                              Current_Stock: currentStock,
                              Reserved_Stock: 0,
                              Available_Stock: currentStock,
                              Reorder_Level: reorderLevel,
                              Safety_Stock: safetyStock,
                              Is_Deleted: false,
                              Last_Updated: new Date().toISOString(),
                                });

                                return true;
                              });

                              if (added) {
                                addedCount++;
                              } else {
                                skippedCount++;
                              }
                        }

                        alert(
                          `Stock import completed.\n` +
                          `New products added: ${addedCount}\n` +
                          `Existing or deleted products skipped: ${skippedCount}`
                        );
                      } catch (error) {
                        console.error("Stock import error:", error);
                        alert("Failed to import stock.");
                      }
                    };

                    reader.readAsArrayBuffer(file);

                  }}
                />

                <label
                  htmlFor="stock-file-input"
                  className="operator-import-btn"
                >
                  Import Stock Excel
                  </label>

                  </div>

              </div>

            <div className="operator-inventory-filters">

              <input
                type="text"
                placeholder="Search Product ID or Product Name..."
                value={inventorySearch}
                onChange={(e) =>
                  setInventorySearch(e.target.value)
                }
              />

              <select
                value={stockFilter}
                onChange={(e) =>
                  setStockFilter(e.target.value)
                }
              >
                <option value="All">
                  All Stock Status
                </option>

                <option value="Available">
                  Available
                </option>

                <option value="Low Stock">
                  Low Stock
                </option>

                <option value="Critical">
                  Critical
                </option>

                <option value="Out of Stock">
                  Out of Stock
                </option>
                </select>

                </div>

                <div className="operator-panel operator-inventory-panel">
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
                    <th>Last Updated</th>
                    <th>Add Stock</th>
                </tr>

                </thead>


                <tbody>
                  {filteredInventory
                    .slice(
                      (currentInventoryPage - 1) * inventoryRowsPerPage,
                      currentInventoryPage * inventoryRowsPerPage
                    )
                    .map((item) => {
                    const current = Number(item.Current_Stock || 0);
                    const reserved = Number(item.Reserved_Stock || 0);
                    const available = Number(item.Available_Stock || 0);
                    const reorder = Number(item.Reorder_Level || 0);
                    const safety = Number(item.Safety_Stock || 0);

                    let statusText = "In Stock";
                    let statusClass = "operator-green-status";

                    if (available <= 0) {
                      statusText = "Out of Stock";
                      statusClass = "operator-red-status";
                    } else if (available <= safety) {
                      statusText = "Critical";
                      statusClass = "operator-red-status";
                    } else if (available <= reorder) {
                      statusText = "Low Stock";
                      statusClass = "operator-yellow-status";
                    }

                    return (
                      <tr key={item.Product_Code}>
                        <td>{item.Product_Code}</td>

                        <td>{item.Product_Name}</td>

                        <td>{current}</td>

                        <td>{reserved}</td>

                        <td>{available}</td>

                        <td>{reorder}</td>

                        <td>
                          <span className={`operator-status ${statusClass}`}>
                            {statusText}
                          </span>
                        </td>

                        <td>
                          {item.Last_Updated ? (
                            <>
                              {new Date(item.Last_Updated).toLocaleDateString("en-GB")}
                              <br />
                              {new Date(item.Last_Updated).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </>
                          ) : (
                            "-"
                          )}
                        </td>

                        <td>
                          <button
                            className="operator-action-btn"
                            onClick={() => setSelectedStockItem(item)}
                          >
                            + Add
                          </button>
                        </td>

                      </tr>
                        );
                        })}
                        </tbody>
                        </table>

                <div className="operator-alert-pagination">

                  <span className="operator-alert-showing">
                    Showing {filteredInventory.length === 0
                      ? 0
                      : (currentInventoryPage - 1) * inventoryRowsPerPage + 1}
                    {" - "}
                    {Math.min(
                      currentInventoryPage * inventoryRowsPerPage,
                      filteredInventory.length
                    )} of {filteredInventory.length} products
                  </span>

                  <div className="operator-alert-page-controls">

                    <button
                      disabled={currentInventoryPage === 1}
                      onClick={() =>
                        setInventoryPage(currentInventoryPage - 1)
                      }
                    >
                      &lt;
                    </button>

                    <span>
                      {currentInventoryPage} / {totalInventoryPages}
                    </span>

                    <button
                      disabled={currentInventoryPage === totalInventoryPages}
                      onClick={() =>
                        setInventoryPage(currentInventoryPage + 1)
                      }
                    >
                      &gt;
                    </button>

                 </div>

                </div>

                </div>
                </>
                )}

                {/* =========================
                    DELIVERY STATUS
                ========================== */}

        {activePage === "delivery" && (
          <>

            {fromDashboard && (
              <button
                className="operator-back-dashboard-btn"
                onClick={() => {
                  setFromDashboard(false);
                  setOpenAlert(null);
                  setActivePage("dashboard");
                }}
              >
                ←
              </button>
            )}

            <div className="operator-topbar">

            <div>
                <h1>Delivery Status</h1>
            </div>

            <div className="operator-profile">
              {renderReportButton()}

                <div className="operator-profile-circle">
                O
                </div>

                <div>
                <strong>Operator</strong>
                <p>operator001</p>
                </div>

            </div>

            </div>

            {/* SUMMARY */}

            <div className="operator-summary-grid operator-processing-summary operator-delivery-summary">

              {[
                {
                  label: "Total Orders",
                  count: deliverySummaryOrders.length,
                  status: "All",
                  subtitle: "All deliveries",
                  color: "operator-pink"
                },
                {
                  label: "Ready for Delivery",
                  count: deliverySummaryOrders.filter(
                    (order) =>
                      order.Delivery_Status === "Ready" ||
                      order.Delivery_Status === "Pending Delivery" ||
                      !order.Delivery_Status
                  ).length,
                  status: "Ready",
                  subtitle: "Awaiting dispatch",
                  color: "operator-pink"
                },
                {
                  label: "Out for Delivery",
                  count: deliverySummaryOrders.filter(
                    (order) => order.Delivery_Status === "Out for Delivery"
                  ).length,
                  status: "Out for Delivery",
                  subtitle: "In transit",
                  color: "operator-blue"
                },
                {
                  label: "Delivered",
                  count: deliverySummaryOrders.filter(
                    (order) => order.Delivery_Status === "Delivered"
                  ).length,
                  status: "Delivered",
                  subtitle: "Successfully delivered",
                  color: "operator-green"
                },
                {
                  label: "Delivery Issues",
                  count: deliverySummaryOrders.filter(
                    (order) =>
                      [
                        "Delivery Delayed",
                        "Not Received",
                        "Returned",
                        "Canceled"
                      ].includes(order.Delivery_Status)
                  ).length,
                  status: "Issues",
                  subtitle: "Requires attention",
                  color: "operator-red"
                }
              ].map((card) => (
                <button
                  type="button"
                  key={card.status}
                  className={`operator-card ${
                    deliveryStatusFilter === card.status
                      ? "processing-card-active"
                      : ""
                  }`}
                  onClick={() =>
                    setDeliveryStatusFilter(
                      deliveryStatusFilter === card.status
                        ? "All"
                        : card.status
                    )
                  }
                >
                  <p>{card.label}</p>
                  <h2>{card.count}</h2>
                  <span className={card.color}>
                    {card.subtitle}
                  </span>
                </button>
              ))}

            </div>


            {/* DELIVERY TABLE */}

            <div className="operator-section-header">

              <div>
                <h3>
                  {showDeliveryHistory ? "Delivery History" : "Delivery Orders"}
                </h3>
              </div>

              {/* BUTTON HISTORY - LETAK SINI */}
              <button
                className="operator-action-btn"
                onClick={() => {
                  setShowDeliveryHistory(!showDeliveryHistory);
                  setDeliveryStatusFilter("All");
                  setDeliverySearch("");
                }}
              >
                {showDeliveryHistory ? "Back to Deliveries" : "Delivery History"}
              </button>

            </div>


            
            <div className="operator-delivery-filters">
              <input
                type="text"
                placeholder="Search Order ID, Customer or Product..."
                value={deliverySearch}
                onChange={(e) => setDeliverySearch(e.target.value)}
              />

              <select
                value={deliveryStatusFilter}
                onChange={(e) => setDeliveryStatusFilter(e.target.value)}
              >
                <option value="All">All Delivery Status</option>
                <option value="Issues">Delivery Issues</option>
                <option value="Ready">Ready</option>
                <option value="Out for Delivery">Out for Delivery</option>
                <option value="Delivered">Delivered</option>
                <option value="Delivery Delayed">Delivery Delayed</option>
                <option value="Not Received">Not Received</option>
                <option value="Returned">Returned</option>
                <option value="Canceled">Canceled</option>
              </select>
            </div>

            <div className="operator-panel operator-delivery-panel">
              <table>

                <thead>

                <tr>
                    <th>Order ID</th>
                    <th>Customer</th>
                    <th>Product</th>
                    <th>Qty</th>
                    <th>QC Status</th>
                    <th>Delivery Status</th>
                    <th>Last Updated</th>
                    <th>Action</th>
                </tr>

                </thead>


                <tbody>
                 {displayedDeliveryOrders.length > 0 ? (
                   
                  [...displayedDeliveryOrders]
                    .sort((a, b) => {
                      const dateA = new Date(
                        `${formatExcelDate(a.Order_Date)} ${a.Order_Time || "00:00"}`
                      );

                      const dateB = new Date(
                        `${formatExcelDate(b.Order_Date)} ${b.Order_Time || "00:00"}`
                      );

                      return dateA - dateB;
                      })
                      .slice(
                        (currentDeliveryPage - 1) * deliveryRowsPerPage,
                        currentDeliveryPage * deliveryRowsPerPage
                      )
                      .map((order) => {

                      const totalQty =
                        order.items?.reduce(
                          (total, item) => total + Number(item.Quantity || 0),
                          0
                        ) || 0;

                      const productNames =
                        order.items
                          ?.map((item) => item.Product_Name)
                          .filter(Boolean)
                          .join(", ") || "-";

                      const deliveryStatus =
                        order.Delivery_Status === "Pending Delivery"
                          ? "Ready"
                          : order.Delivery_Status ||
                            (order.QC_Status === "Approved" ||
                            order.QC_Result === "Passed" ||
                            order.QC_Result === "Passed (After Recheck)" ||
                            order.Order_Status === "QC Approved" ||
                            order.Order_Status === "Ready for Delivery"
                              ? "Ready"
                              : "-");

                      const lastUpdated =
                        order.Delivery_Updated_At ||
                        order.QC_Completed_At ||
                        order.Sent_To_QC_At ||
                        order.Processed_At ||
                        null;

                      return (
                        <tr key={order.Order_ID}>
                          <td>{order.Order_ID}</td>

                          <td>{order.Customer_Name || "-"}</td>

                          <td>{productNames}</td>

                          <td>{totalQty}</td>

                          <td>
                            <span className="operator-status operator-green-status">
                              {order.QC_Result || "Passed"}
                            </span>
                          </td>

                          <td>
                            <span
                              className={
                                deliveryStatus === "Delivered"
                                  ? "operator-status operator-green-status"
                                  : deliveryStatus === "Out for Delivery"
                                  ? "operator-status operator-blue-status"
                                  : deliveryStatus === "Ready"
                                  ? "operator-status operator-pink-status"
                                  : deliveryStatus === "Delivery Delayed"
                                  ? "operator-status operator-yellow-status"
                                  : "operator-status operator-red-status"
                              }
                            >
                              {deliveryStatus}
                            </span>
                          </td>

                          <td>
                            {lastUpdated ? (
                              <>
                                {new Date(lastUpdated).toLocaleDateString("en-GB")}
                                <br />
                                {new Date(lastUpdated).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </>
                            ) : (
                              "-"
                            )}
                          </td>

                          <td>
                            {deliveryStatus === "Ready" && (
                              <button
                                className="operator-action-btn"
                                onClick={() => handleDeliveryStatus(order, "Out for Delivery")}
                              >
                                Out for Delivery
                              </button>
                            )}

                            
                            {deliveryStatus === "Out for Delivery" && (
                              <div
                                className="operator-delivery-actions"
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "8px",
                                  flexWrap: "nowrap",
                                }}
                              >
                                <button
                                  className="operator-action-btn"
                                  style={{ whiteSpace: "nowrap", flexShrink: 0 }}
                                  onClick={() => handleDeliveryStatus(order, "Delivered")}
                                >
                                  Delivered
                                </button>

                                <select
                                  className="operator-delivery-problem-select"
                                  style={{
                                    width: "115px",
                                    minWidth: "115px",
                                    flexShrink: 0,
                                  }}
                                  defaultValue=""
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      handleDeliveryStatus(order, e.target.value);
                                    }
                                  }}
                                >
                                  <option value="">Problem</option>
                                  <option value="Delivery Delayed">Delivery Delayed</option>
                                  <option value="Not Received">Not Received</option>
                                  <option value="Returned">Returned</option>
                                  <option value="Canceled">Canceled</option>
                                </select>
                              </div>
                            )}


                            {deliveryStatus === "Delivery Delayed" && (
                              <>
                                <button
                                  className="operator-action-btn"
                                  onClick={() =>
                                    handleDeliveryStatus(order, "Out for Delivery")
                                  }
                                >
                                  Resume Delivery
                                </button>

                                <select
                                  className="operator-delivery-problem-select"
                                  defaultValue=""
                                  onChange={(e) => {
                                    if (e.target.value) {
                                      handleDeliveryStatus(order, e.target.value);
                                    }
                                  }}
                                >
                                  <option value="">Update Problem</option>
                                  <option value="Not Received">
                                    Not Received
                                  </option>
                                  <option value="Returned">
                                    Returned
                                  </option>
                                  <option value="Canceled">
                                    Canceled
                                  </option>
                                </select>
                              </>
                            )}

                            {[
                              "Delivered",
                              "Not Received",
                              "Returned",
                              "Canceled",
                            ].includes(deliveryStatus) && (
                              <button
                                className="operator-action-btn disabled-btn"
                                disabled
                              >
                                Completed
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan="8" style={{ textAlign: "center" }}>
                        No delivery orders available.
                      </td>
                    </tr>
                  )}
                </tbody>

            </table>

            <div className="operator-alert-pagination">

            <span className="operator-alert-showing">
              Showing {displayedDeliveryOrders.length === 0
                ? 0
                : (currentDeliveryPage - 1) * deliveryRowsPerPage + 1}
              {" - "}
              {Math.min(
                currentDeliveryPage * deliveryRowsPerPage,
                displayedDeliveryOrders.length
              )} of {displayedDeliveryOrders.length} orders
            </span>

            <div className="operator-alert-page-controls">

              <button
                disabled={currentDeliveryPage === 1}
                onClick={() =>
                  setDeliveryPage(currentDeliveryPage - 1)
                }
              >
                &lt;
              </button>

              <span>
                {currentDeliveryPage} / {totalDeliveryPages}
              </span>

              <button
                disabled={currentDeliveryPage === totalDeliveryPages}
                onClick={() =>
                  setDeliveryPage(currentDeliveryPage + 1)
                }
              >
                &gt;
              </button>

            </div>

          </div>

            </div>

            {fromDashboard && (
              <button
                className="operator-back-dashboard-btn"
                aria-label="Back to Dashboard"
                onClick={() => {
                  setFromDashboard(false);
                  setOpenAlert(null);
                  setActivePage("dashboard");
                }}
              >
                ←
              </button>
            )}
        </>

        )}

  
        {/* =========================
            REPORTS
        ========================== */}

        {activePage === "reports" && (
        <>
            <div className="operator-topbar">

            <div>
                <h1>Reports</h1>

                <p>
                View operational activity and order processing reports
                </p>
            </div>


            <div className="operator-profile">
  {renderReportButton()}

                <div className="operator-profile-circle">
                O
                </div>

                <div>
                <strong>Operator</strong>
                <p>operator001</p>
                </div>

            </div>

            </div>

            {/* REPORT TYPES */}

            <div className="operator-report-grid">

            <div className="operator-report-card">

                <h3>
                Order Processing Report
                </h3>

                <p>
                Summary of new orders, processed orders,
                prepared orders and orders sent to QC.
                </p>

                <button className="operator-action-btn">
                View Report
                </button>

            </div>


            <div className="operator-report-card">

                <h3>
                Inventory Activity Report
                </h3>

                <p>
                Summary of reserved stock, available stock
                and stock issues during order processing.
                </p>

                <button className="operator-action-btn">
                View Report
                </button>

            </div>


            <div className="operator-report-card">

                <h3>
                Delivery Activity Report
                </h3>

                <p>
                Summary of dispatched, delivered
                and delayed orders.
                </p>

                <button className="operator-action-btn">
                View Report
                </button>

            </div>


            <div className="operator-report-card">

                <h3>
                Alert Report
                </h3>

                <p>
                Summary of operational alerts,
                warnings and resolved issues.
                </p>

                <button className="operator-action-btn">
                View Report
                </button>

            </div>

            </div>


            {/* REPORT HISTORY */}

            <div className="operator-panel">

            <div className="operator-section-header">

                <div>
                <h3>Report History</h3>

                <p className="operator-section-subtitle">
                    View previously generated operational reports
                </p>
                </div>

            </div>


            <div className="operator-report-filters">

                <input
                type="text"
                placeholder="Search Report ID or Report Name..."
                />


                <select>

                <option>
                    All Report Types
                </option>

                <option>
                    Order Processing
                </option>

                <option>
                    Inventory Activity
                </option>

                <option>
                    Delivery Activity
                </option>

                <option>
                    Alert Report
                </option>

                </select>

            </div>


            <table>

                <thead>

                <tr>
                    <th>Report ID</th>
                    <th>Report Name</th>
                    <th>Report Type</th>
                    <th>Period</th>
                    <th>Generated Date</th>
                    <th>Generated By</th>
                    <th>Action</th>
                </tr>

                </thead>


                <tbody>

                <tr>
                    <td>OPR001</td>
                    <td>Daily Order Processing</td>
                    <td>Order Processing</td>
                    <td>Daily</td>

                    <td>
                    25/09/2026
                    <br />
                    05:00 PM
                    </td>

                    <td>Operator 01</td>

                    <td>
                    <button className="operator-action-btn">
                        View
                    </button>
                    </td>
                </tr>


                <tr>
                    <td>OPR002</td>
                    <td>Stock Activity Summary</td>
                    <td>Inventory Activity</td>
                    <td>Daily</td>

                    <td>
                    24/09/2026
                    <br />
                    05:00 PM
                    </td>

                    <td>Operator 01</td>

                    <td>
                    <button className="operator-action-btn">
                        View
                    </button>
                    </td>
                </tr>


                <tr>
                    <td>OPR003</td>
                    <td>Delivery Status Summary</td>
                    <td>Delivery Activity</td>
                    <td>Weekly</td>

                    <td>
                    23/09/2026
                    <br />
                    04:30 PM
                    </td>

                    <td>Operator 01</td>

                    <td>
                    <button className="operator-action-btn">
                        View
                    </button>
                    </td>
                </tr>


                <tr>
                    <td>OPR004</td>
                    <td>Operational Alert Summary</td>
                    <td>Alert Report</td>
                    <td>Weekly</td>

                    <td>
                    22/09/2026
                    <br />
                    03:45 PM
                    </td>

                    <td>Operator 01</td>

                    <td>
                    <button className="operator-action-btn">
                        View
                    </button>
                    </td>
                </tr>

                </tbody>

            </table>

            </div>
        </>
        )}

      </main>

    </div>
  );
}

export default OperatorDashboard;