import { useState, useEffect, useRef } from "react";
import "./QCDashboard.css";
import { db } from "./firebase";
import {
  collection,
  getDocs,
  getDoc,
  doc,
  updateDoc,
  onSnapshot,
  addDoc,
  setDoc,
  runTransaction,
  serverTimestamp,
} from "firebase/firestore";
import { recordStockHistory } from "./stockHistory";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

function QCDashboard({ onLogout }) {
  const [activePage, setActivePage] = useState("dashboard");
  const [fromDashboard, setFromDashboard] = useState(false);
  const [showReportMenu, setShowReportMenu] = useState(false);
  useEffect(() => {
    setShowReportMenu(false);
  }, [activePage]);
  const [pendingReportType, setPendingReportType] = useState("All");
  const [resultReportType, setResultReportType] = useState("All");
  const [selectedInspection, setSelectedInspection] = useState(null);
  const [selectedProductIndex, setSelectedProductIndex] = useState(0);
  const [productChecklists, setProductChecklists] = useState({});
  const [productInspectionResults, setProductInspectionResults] = useState({});
  const inspectionFormRef = useRef(null);
  const [inspectionStatuses, setInspectionStatuses] = useState({});
  const [qcOrders, setQcOrders] = useState([]);
  const [inspectionMode, setInspectionMode] = useState("normal");
  const [returnOrders, setReturnOrders] = useState([]);
  const [selectedReturnInspection, setSelectedReturnInspection] = useState(null);
  const [returnInspectionItems, setReturnInspectionItems] = useState([]);
  const [returnRemarks, setReturnRemarks] = useState("");
  const [isSavingReturn, setIsSavingReturn] = useState(false);
  const [pendingSearch, setPendingSearch] = useState("");
  const [pendingPage, setPendingPage] = useState(1);
  const pendingRowsPerPage = 5;
  const [resultSearch, setResultSearch] = useState("");
  const [resultMode, setResultMode] = useState("normal");
  const [resultPage, setResultPage] = useState(1);
  const resultRowsPerPage = 5;
  const [resultStatusFilter, setResultStatusFilter] = useState("All");
    useEffect(() => {
    setResultPage(1);
  }, [resultSearch, resultStatusFilter]);
  const [pendingStatusFilter, setPendingStatusFilter] = useState("All");
  const [showPriorityOnly, setShowPriorityOnly] = useState(false);
    useEffect(() => {
    setPendingPage(1);
  }, [pendingSearch, pendingStatusFilter, showPriorityOnly]);
  const [inspectionChecklist, setInspectionChecklist] = useState({
    correctProduct: false,
    correctQuantity: false,
    productConditionGood: false,
    packagingGood: false,
    expiryDateValid: false,
  });

const [recheckNote, setRecheckNote] = useState("");
const [showRejectReason, setShowRejectReason] = useState(false);
const [inspectionResults, setInspectionResults] = useState([]);
const [selectedResult, setSelectedResult] = useState(null);
const [qualityHistory, setQualityHistory] = useState([]);
const [showRecurringDetails, setShowRecurringDetails] = useState(false);
const [activeHistoryCard, setActiveHistoryCard] = useState("overview");
const [showProductRankings, setShowProductRankings] = useState(false);
const [productRankingLimit, setProductRankingLimit] = useState(5);
const [productRankingPage, setProductRankingPage] = useState(1);
const productRankingRowsPerPage = 5;

useEffect(() => {
    setProductRankingPage(1);
  }, [productRankingLimit, showProductRankings]);
const productRankingRef = useRef(null);
const problematicProductRef = useRef(null);

useEffect(() => {
  if (showProductRankings) {
    productRankingRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }
}, [showProductRankings]);

const closeProductRankings = () => {
  setShowProductRankings(false);

  problematicProductRef.current?.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
};
const [historySearch, setHistorySearch] = useState("");
const [historyResultFilter, setHistoryResultFilter] = useState("All");
const [historyIssueFilter, setHistoryIssueFilter] = useState("All");
const [historyPage, setHistoryPage] = useState(1);
const historyRowsPerPage = 5;
  useEffect(() => {
    setHistoryPage(1);
  }, [
    historySearch,
    historyResultFilter,
    historyIssueFilter,
    activeHistoryCard
  ]);
const emptyProductChecklist = () => ({
  correctProduct: false,
  correctQuantity: false,
  productConditionGood: false,
  packagingGood: false,
  expiryDateValid: false,
});

const updateProductChecklist = (field, checked) => {
  setProductChecklists((prev) => ({
    ...prev,
    [selectedProductIndex]: {
      ...(prev[selectedProductIndex] || emptyProductChecklist()),
      [field]: checked,
    },
  }));

  setProductInspectionResults((prev) => {
    const updated = { ...prev };
    delete updated[selectedProductIndex];
    return updated;
  });
};

const currentProductChecklist =
  productChecklists[selectedProductIndex] ||
  emptyProductChecklist();

const currentProduct =
  selectedInspection?.items?.[selectedProductIndex] || null;
 
 const saveProductInspection = (result) => {
  if (!currentProduct) return;

  const checklist = currentProductChecklist;

  if (
    result === "Passed" &&
    !Object.values(checklist).every(Boolean)
  ) {
    alert("Please complete all checklist items before passing this product.");
    return;
  }

  setProductInspectionResults((prev) => ({
    ...prev,
    [selectedProductIndex]: {
      productName: currentProduct.Product_Name,
      quantity: currentProduct.Quantity,
      result,
      checklist,
      rejectionReasons,
    },
  }));
}; 

const getProductRejectionReasons = (checklist) => {
  const reasons = [];

  if (!checklist.correctProduct) {
    reasons.push("Wrong Product");
  }

  if (!checklist.correctQuantity) {
    reasons.push("Quantity Mismatch");
  }

  if (!checklist.productConditionGood) {
    reasons.push("Product Damaged");
  }

  if (!checklist.packagingGood) {
    reasons.push("Damaged Packaging");
  }

  if (!checklist.expiryDateValid) {
    reasons.push("Expiry Issue");
  }

  return reasons;
};

const handleContinueProduct = () => {
  if (!selectedInspection) return;

  const totalProducts = selectedInspection.items.length;

  const checklist = {
    ...currentProductChecklist,
  };

  const allPassed = Object.values(checklist).every(
    (value) => value === true
  );

  const result = allPassed ? "Passed" : "Rejected";

  const rejectionReasons = allPassed
  ? []
  : getProductRejectionReasons(checklist);

  
  const updatedResults = {
    ...productInspectionResults,
    [selectedProductIndex]: {
      productName: currentProduct.Product_Name,
      quantity: currentProduct.Quantity,
      result,
      checklist,
      rejectionReasons,
    },
  };


  setProductInspectionResults(updatedResults);

  if (selectedProductIndex < totalProducts - 1) {
    setSelectedProductIndex(selectedProductIndex + 1);
  }
};

const rejectedProducts = Object.values(
  productInspectionResults
).filter((item) => item.result === "Rejected");



useEffect(() => {
  const unsubscribe = onSnapshot(
    collection(db, "orders"),

    (querySnapshot) => {
      const allOrders = querySnapshot.docs.map((document) => ({
        id: document.id,
        ...document.data(),
      }));

      const orders = allOrders.filter(
        (order) =>
          order.Order_Status === "Waiting QC" &&
          ["Pending", "Inspecting", "Recheck"].includes(
            order.QC_Status
          )
      );

      const returnedOrders = allOrders.filter(
        (order) =>
          order.Delivery_Status === "Returned" &&
          ["Pending", "Inspecting"].includes(
            order.Return_QC_Status
          )
      );

      setQcOrders(orders);
      setReturnOrders(returnedOrders);
    },

    (error) => {
      console.error("Error listening to QC orders:", error);
    }
  );

  return () => unsubscribe();
}, []);

useEffect(() => {
  const unsubscribe = onSnapshot(
    collection(db, "qc_inspections"),
    (snapshot) => {
      const results = snapshot.docs.map((document) => {
        const record = document.data();

        return {
          id: document.id,
          orderId: record.Order_ID || "-",
          customer: record.Customer_Name || "-",

          product: (record.items || [])
            .map((item) => item.Product_Name || "-")
            .join(", "),

          qty: (record.items || []).reduce(
            (total, item) => total + Number(item.Quantity || 0),
            0
          ),

          result: record.QC_Result || "-",
          inspectionType: record.Inspection_Type || "Normal",
          returnItems: record.Return_QC_Items || [],
          returnRemarks: record.Return_QC_Remarks || "",
          inspectedAt: record.QC_Inspected_At || "-",
          inspector: record.Inspector || "-",
          items: record.items || [],
          productInspections: record.QC_Product_Inspections || [],
          returnItems: record.Return_QC_Items || [],
          returnRemarks: record.Return_QC_Remarks || "",
          rejectedProducts: record.QC_Rejected_Products || [],

          remarks:
            record.QC_Reject_Note ||
            (record.QC_Result === "Passed"
              ? "All quality checks passed"
              : record.QC_Result === "Passed (After Reject)"
              ? "Issue corrected after rejection"
              : record.QC_Result === "Passed (After Recheck)"
              ? "Issue corrected after recheck"
              : "-"),
        };
      });

      setInspectionResults(results);
    },
    (error) => {
      console.error("Error loading QC inspection history:", error);
    }
  );

  return () => unsubscribe();
}, []);


useEffect(() => {
  const unsubscribe = onSnapshot(
    collection(db, "qc_inspections"),
    (snapshot) => {
      const history = snapshot.docs.map((document) => {
        const record = document.data();
        const result = record.QC_Result || "-";

        const returnItems = record.Return_QC_Items || [];

        const damagedQuantity = returnItems.reduce(
          (total, item) =>
            total + Number(item.Damaged_Quantity || 0),
          0
        );

        const qualityIssue =
          result === "Return Completed"
            ? damagedQuantity > 0
              ? `Damaged Return (${damagedQuantity} units)`
              : "Returned in Good Condition"
            : result === "Rejected" || result === "Recheck"
            ? record.QC_Reject_Note || "-"
            : result === "Passed"
            ? "No Issue"
            : "Issue Corrected";

        return {
          id: document.id,
          date: record.QC_Inspected_At || "-",
          orderId: record.Order_ID || "-",
          rejectedProducts: record.QC_Rejected_Products || [],
          productInspections: record.QC_Product_Inspections || [],
          inspectionType: record.Inspection_Type || "Normal",
          returnItems,
          damagedQuantity,
          returnRemarks: record.Return_QC_Remarks || "",

          product: (record.items || [])
            .map((item) => item.Product_Name || "-")
            .join(", "),

          operator: "Operator 01",
          result,
          qualityIssue,
          inspector: record.Inspector || "QC 01",
        };
      });

      setQualityHistory(history);
    },
    (error) => {
      console.error("Error loading Quality History:", error);
    }
  );

  return () => unsubscribe();
}, []);

const newQCOrderCount = qcOrders.filter(
  (order) => order.QC_Viewed !== true
).length;

const handleOpenPendingInspection = async () => {
  setActivePage("pending");

  try {
    const unreadOrders = qcOrders.filter(
      (order) => order.QC_Viewed !== true
    );

    for (const order of unreadOrders) {
      await updateDoc(
        doc(db, "orders", order.Order_ID),
        {
          QC_Viewed: true,
        }
      );
    }

    setQcOrders((prevOrders) =>
      prevOrders.map((order) => ({
        ...order,
        QC_Viewed: true,
      }))
    );
  } catch (error) {
    console.error("Error marking QC orders as viewed:", error);
  }
};

const normalQualityHistory = qualityHistory.filter(
  (record) =>
    record.inspectionType !== "Return" &&
    record.result !== "Return Completed"
);

const totalInspections = normalQualityHistory.length;

const totalPassed = normalQualityHistory.filter(
  (record) =>
    record.result === "Passed" ||
    record.result === "Passed (After Recheck)" ||
    record.result === "Passed (After Reject)"
).length;

const totalIssues = normalQualityHistory.filter(
  (record) =>
    record.result === "Rejected" ||
    record.result === "Recheck"
).length;

const historyPassRate =
  totalInspections > 0
    ? (totalPassed / totalInspections) * 100
    : 0;

const historyIssueRate =
  totalInspections > 0
    ? (totalIssues / totalInspections) * 100
    : 0;

const historyOtherRate = Math.max(
  0,
  100 - historyPassRate - historyIssueRate
);


const recurringIssueData = {};

qualityHistory
  .filter((record) => record.result === "Rejected")
  .forEach((record) => {
    const failedProducts = (record.productInspections || [])
      .filter((product) => product.result === "Rejected");

    failedProducts.forEach((product) => {
      const name = product.productName;
      if (!name) return;

      const checklist = product.checklist || {};
      const reasons = [];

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

      if (reasons.length === 0) {
        reasons.push(...(product.rejectionReasons || []));
      }

      reasons.forEach((reason) => {
        const key = JSON.stringify([name, reason]);

        if (!recurringIssueData[key]) {
          recurringIssueData[key] = {
            productName: name,
            issue: reason,
            orderIds: new Set(),
          };
        }

        recurringIssueData[key].orderIds.add(record.orderId);
      });
    });

    (record.rejectedProducts || []).forEach((product) => {
      const name = product.Product_Name;
      if (!name) return;

      const hasInspection = failedProducts.some(
        (item) => item.productName === name
      );

      if (hasInspection) return;

      (product.Rejection_Reasons || []).forEach((reason) => {
        const key = JSON.stringify([name, reason]);

        if (!recurringIssueData[key]) {
          recurringIssueData[key] = {
            productName: name,
            issue: reason,
            orderIds: new Set(),
          };
        }

        recurringIssueData[key].orderIds.add(record.orderId);
      });
    });
  });

const recurringIssueList = Object.values(recurringIssueData)
  .filter((item) => item.orderIds.size >= 2)
  .map((item) => ({
    productName: item.productName,
    issue: item.issue,
    count: item.orderIds.size,
  }))
  .sort((a, b) => b.count - a.count);

const recurringIssues = recurringIssueList.length;



const productIssueCounts = qualityHistory.reduce((acc, record) => {
  if (record.result !== "Rejected") return acc;

  (record.rejectedProducts || []).forEach((product) => {
    const productName = product.Product_Name;

    if (!productName) return;

    if (!acc[productName]) {
      acc[productName] = {
        count: 0,
        issues: {},
        rejectedCount: 0,
        passedAfterRecheckCount: 0,
      };
    }

    acc[productName].count += 1;
    acc[productName].rejectedCount += 1;

    const inspection = (record.productInspections || []).find(
      (item) => item.productName === productName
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

    const finalReasons =
      reasons.length > 0
        ? reasons
        : product.Rejection_Reasons || [];

    finalReasons.forEach((reason) => {
      acc[productName].issues[reason] =
        (acc[productName].issues[reason] || 0) + 1;
    });
  });

  return acc;
}, {});

const problematicProductRankings = Object.entries(productIssueCounts)
  .map(([productName, data]) => {

    const rejectedOrders = new Set(
      qualityHistory
        .filter(record =>
          record.result === "Rejected" &&
          (record.rejectedProducts || []).some(
            product => product.Product_Name === productName
          )
        )
        .map(record => record.orderId)
    ).size;

    return {
      productName,
      rejectedCount: rejectedOrders,
      mainIssue:
        Object.entries(data.issues)
          .sort((a, b) => b[1] - a[1])[0]?.[0] || "-"
    };
  })
  .sort((a, b) =>
    b.rejectedCount - a.rejectedCount ||
    a.productName.localeCompare(b.productName)
  );

  const limitedProductRankings = problematicProductRankings
  .slice(0, productRankingLimit);

const totalRankingPages = Math.max(
  1,
  Math.ceil(
    limitedProductRankings.length / productRankingRowsPerPage
  )
);

const currentRankingPage = Math.min(
  productRankingPage,
  totalRankingPages
);

const rankingStartIndex =
  (currentRankingPage - 1) * productRankingRowsPerPage;

const paginatedProductRankings = limitedProductRankings.slice(
  rankingStartIndex,
  rankingStartIndex + productRankingRowsPerPage
);

const highestIssueCount = Math.max(
  0,
  ...Object.values(productIssueCounts).map((product) => product.count)
);

const mostProblematicProducts = Object.entries(productIssueCounts)
  .filter(([, data]) => data.count === highestIssueCount)
  .sort(([nameA], [nameB]) => nameA.localeCompare(nameB));

const mostProblematicProductCount = highestIssueCount;

const mostCommonIssue = (() => {
  const issues = {};

  mostProblematicProducts.forEach(([, data]) => {
    Object.entries(data.issues).forEach(([reason, count]) => {
      issues[reason] = (issues[reason] || 0) + count;
    });
  });

  return (
    Object.entries(issues).sort((a, b) => b[1] - a[1])[0]?.[0] || "-"
  );
})();

const mostProblematicRejectedCount = new Set(
  qualityHistory
    .filter(
      (record) =>
        record.result === "Rejected" &&
        (record.rejectedProducts || []).some((product) =>
          mostProblematicProducts.some(
            ([name]) => name === product.Product_Name
          )
        )
    )
    .map((record) => record.orderId)
).size;

const mostProblematicRecheckPassedCount = qualityHistory.filter(
  (record) =>
    record.result === "Passed (After Recheck)" &&
    mostProblematicProducts.some(([name]) =>
      record.product.split(", ").includes(name)
    )
).length;

const maxProblematicCount = Math.max(
  mostProblematicRejectedCount,
  mostProblematicRecheckPassedCount,
  1
);

const commonIssueCounts = qualityHistory.reduce((acc, record) => {
  if (record.result !== "Rejected") return acc;

  const orderReasons = new Set();

  const getReasonsFromChecklist = (checklist) => {
    if (!checklist) return [];

    const reasons = [];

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

    return reasons;
  };

  // Baca semua produk Rejected dalam inspection
  const failedInspections = (record.productInspections || [])
    .filter((product) => product.result === "Rejected");

  failedInspections.forEach((product) => {
    const reasons = getReasonsFromChecklist(product.checklist);

    const finalReasons = reasons.length > 0
      ? reasons
      : product.rejectionReasons || [];

    finalReasons.forEach((reason) => orderReasons.add(reason));
  });

  // Sokong rekod lama yang ada QC_Rejected_Products
  (record.rejectedProducts || []).forEach((product) => {
    const inspection = (record.productInspections || []).find(
      (item) => item.productName === product.Product_Name
    );

    const reasons = inspection
      ? getReasonsFromChecklist(inspection.checklist)
      : [];

    const finalReasons = reasons.length > 0
      ? reasons
      : product.Rejection_Reasons || [];

    finalReasons.forEach((reason) => orderReasons.add(reason));
  });

  // Setiap jenis masalah dikira sekali bagi setiap order
  orderReasons.forEach((reason) => {
    acc[reason] = (acc[reason] || 0) + 1;
  });

  return acc;
}, {});

const getQualityIssueReasons = (record) => {
  const reasons = new Set();

  (record.productInspections || [])
    .filter((product) => product.result === "Rejected")
    .forEach((product) => {
      const checklist = product.checklist || {};

      if (checklist.correctProduct === false)
        reasons.add("Wrong Product");

      if (checklist.correctQuantity === false)
        reasons.add("Quantity Mismatch");

      if (checklist.productConditionGood === false)
        reasons.add("Product Damaged");

      if (checklist.packagingGood === false)
        reasons.add("Damaged Packaging");

      if (checklist.expiryDateValid === false)
        reasons.add("Expiry Issue");

      (product.rejectionReasons || []).forEach((reason) =>
        reasons.add(reason)
      );
    });

  (record.rejectedProducts || []).forEach((product) => {
    (product.Rejection_Reasons || []).forEach((reason) =>
      reasons.add(reason)
    );
  });

  return [...reasons];
};

const getQualityIssueDisplay = (record) => {
  if (record.result === "Return Completed") {
    return record.qualityIssue;
  }

  if (record.result === "Passed") return "No Issue";

  let reasons = getQualityIssueReasons(record);

  // Untuk Passed After Recheck, baca rekod Rejected terdahulu
  if (record.result === "Passed (After Recheck)") {
    reasons = [
      ...new Set(
        qualityHistory
          .filter(
            (previous) =>
              previous.orderId === record.orderId &&
              previous.result === "Rejected" &&
              new Date(previous.date).getTime() <
                new Date(record.date).getTime()
          )
          .flatMap(getQualityIssueReasons)
      ),
    ];
  }

  return reasons.length > 0
    ? reasons.join(", ")
    : "Reason not recorded";
};



const filteredQualityHistory = qualityHistory.filter((record) => {

  if (
    activeHistoryCard === "Issues" &&
    !["Rejected", "Recheck"].includes(record.result) &&
    !(
      record.result === "Return Completed" &&
      record.damagedQuantity > 0
    )
  ) {
    return false;
  }

  if (
    activeHistoryCard === "Passed" &&
    ![
      "Passed",
      "Passed (After Recheck)",
      "Passed (After Reject)"
    ].includes(record.result)
  ) {
    return false;
  }

  const issueReasons = new Set();

  (record.productInspections || [])
    .filter((product) => product.result === "Rejected")
    .forEach((product) => {
      const checklist = product.checklist || {};

      if (checklist.correctProduct === false)
        issueReasons.add("Wrong Product");

      if (checklist.correctQuantity === false)
        issueReasons.add("Quantity Mismatch");

      if (checklist.productConditionGood === false)
        issueReasons.add("Product Damaged");

      if (checklist.packagingGood === false)
        issueReasons.add("Damaged Packaging");

      if (checklist.expiryDateValid === false)
        issueReasons.add("Expiry Issue");

      (product.rejectionReasons || []).forEach((reason) =>
        issueReasons.add(reason)
      );
    });

  (record.rejectedProducts || []).forEach((product) => {
    (product.Rejection_Reasons || []).forEach((reason) =>
      issueReasons.add(reason)
    );
  });

  const qualityIssue = String(record.qualityIssue || "");

  const searchText = historySearch.trim().toLowerCase();

  const matchesSearch =
    String(record.orderId || "").toLowerCase().includes(searchText) ||
    String(record.product || "").toLowerCase().includes(searchText) ||
    qualityIssue.toLowerCase().includes(searchText) ||
    [...issueReasons].some((reason) =>
      reason.toLowerCase().includes(searchText)
    );

  const matchesResult =
    historyResultFilter === "All" ||
    record.result === historyResultFilter ||
    (
      historyResultFilter === "Passed" &&
      [
        "Passed (After Recheck)",
        "Passed (After Reject)"
      ].includes(record.result)
    );

  const matchesIssue =
    historyIssueFilter === "All" ||
    (historyIssueFilter === "No Issue"
      ? record.result === "Passed" || qualityIssue === "No Issue"
      : issueReasons.has(historyIssueFilter) ||
        qualityIssue.toLowerCase().includes(
          historyIssueFilter.toLowerCase()
        ));

  return matchesSearch && matchesResult && matchesIssue;
});

const totalHistoryPages = Math.max(
  1,
  Math.ceil(filteredQualityHistory.length / historyRowsPerPage)
);

const currentHistoryPage = Math.min(
  historyPage,
  totalHistoryPages
);

const historyStartIndex =
  (currentHistoryPage - 1) * historyRowsPerPage;

const paginatedQualityHistory = [...filteredQualityHistory]
  .sort(
    (a, b) =>
      new Date(b.date || 0) -
      new Date(a.date || 0)
  )
  .slice(
    historyStartIndex,
    historyStartIndex + historyRowsPerPage
  );

const waitingInspectionCount = qcOrders.filter(
  (order) => order.QC_Status === "Pending"
).length;

const inspectingCount = qcOrders.filter(
  (order) => order.QC_Status === "Inspecting"
).length;

const recheckRequiredCount = qcOrders.filter(
  (order) => order.QC_Status === "Recheck"
).length;

const priorityOrders = qcOrders.filter((order) => {
  // Recheck sent by Operator = urgent
  if (order.QC_Status === "Recheck") {
    return true;
  }

  // Only pending orders can become overdue
  if (
    order.QC_Status !== "Pending" ||
    !order.Sent_To_QC_At
  ) {
    return false;
  }

  const sentTime = new Date(order.Sent_To_QC_At).getTime();

  if (Number.isNaN(sentTime)) {
    return false;
  }

  const waitingHours =
    (Date.now() - sentTime) / (1000 * 60 * 60);

  return waitingHours >= 48;
});

const priorityInspectionCount = priorityOrders.length;


const filteredReturnOrders = returnOrders.filter((order) => {
  const searchText = pendingSearch.trim().toLowerCase();

  const productNames = (order.items || [])
    .map((item) => item.Product_Name || "")
    .join(" ")
    .toLowerCase();

  const matchesSearch =
    String(order.Order_ID || "")
      .toLowerCase()
      .includes(searchText) ||
    String(order.Customer_Name || order.Customer || "")
      .toLowerCase()
      .includes(searchText) ||
    productNames.includes(searchText);

  const matchesStatus =
    pendingStatusFilter === "All" ||
    order.Return_QC_Status === pendingStatusFilter;

  return matchesSearch && matchesStatus;
});

const totalReturnPages = Math.max(
  1,
  Math.ceil(filteredReturnOrders.length / pendingRowsPerPage)
);

const currentReturnPage = Math.min(
  pendingPage,
  totalReturnPages
);

const returnStartIndex =
  (currentReturnPage - 1) * pendingRowsPerPage;

const paginatedReturnOrders = filteredReturnOrders.slice(
  returnStartIndex,
  returnStartIndex + pendingRowsPerPage
);


const filteredQCOrders = qcOrders.filter((order) => {
  const searchText = pendingSearch.toLowerCase();

  const productNames = (order.items || [])
    .map((item) => item.Product_Name || "")
    .join(" ")
    .toLowerCase();

  const matchesSearch =
  String(order.Order_ID || "")
    .toLowerCase()
    .includes(searchText) ||
  String(order.Customer_Name || order.Customer || "")
    .toLowerCase()
    .includes(searchText) ||
  productNames.includes(searchText);

const matchesStatus =
  pendingStatusFilter === "All" ||
  order.QC_Status === pendingStatusFilter;

const matchesPriority =
  !showPriorityOnly ||
  priorityOrders.some(
    (priorityOrder) =>
      priorityOrder.Order_ID === order.Order_ID
  );

return matchesSearch && matchesStatus && matchesPriority;
});

const totalPendingPages = Math.max(
  1,
  Math.ceil(filteredQCOrders.length / pendingRowsPerPage)
);

const currentPendingPage = Math.min(
  pendingPage,
  totalPendingPages
);

const pendingStartIndex =
  (currentPendingPage - 1) * pendingRowsPerPage;

const paginatedQCOrders = [...filteredQCOrders]
  .sort(
    (a, b) =>
      new Date(a.Sent_To_QC_At || 0) -
      new Date(b.Sent_To_QC_At || 0)
  )
  .slice(
    pendingStartIndex,
    pendingStartIndex + pendingRowsPerPage
  );

useEffect(() => {
  if (selectedInspection && inspectionFormRef.current) {
    inspectionFormRef.current.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }
}, [selectedInspection]);

const totalInspectionResults = inspectionResults.length;

const passedInspectionResults = inspectionResults.filter(
  (result) =>
    result.result === "Passed" ||
    result.result === "Passed (After Recheck)" ||
    result.result === "Passed (After Reject)"
).length;

const rejectedInspectionResults = inspectionResults.filter(
  (result) => result.result === "Rejected"
).length;

const recheckInspectionResults = inspectionResults.filter(
  (result) => result.result === "Recheck"
).length;

const completedInspectionCount =
  passedInspectionResults + rejectedInspectionResults;

const inspectionPassRate =
  completedInspectionCount > 0
    ? Math.round(
        (passedInspectionResults / completedInspectionCount) * 100
      )
    : 0;

const inspectionStatusData = [
  { name: "Waiting", count: waitingInspectionCount, color: "#CDA8B9" },
  { name: "Inspecting", count: inspectingCount, color: "#A47C92" },
  { name: "Passed", count: passedInspectionResults, color: "#75465D" },
  { name: "Rejected", count: rejectedInspectionResults, color: "#C96B7D" },
  { name: "Recheck", count: recheckRequiredCount, color: "#D9A64D" }
];

const maxInspectionCount = Math.max(
  1,
  ...inspectionStatusData.map((item) => item.count)
);

const damagedReturnCount = qualityHistory
  .filter((record) => record.result === "Return Completed")
  .reduce((total, record) => {
    const damagedProducts = new Set(
      (record.returnItems || [])
        .filter((item) => Number(item.Damaged_Quantity) > 0)
        .map((item) => item.Product_Code || item.Product_Name)
    );

    return total + damagedProducts.size;
  }, 0);

const qualityIssueChartData = [
  "Wrong Product",
  "Quantity Mismatch",
  "Product Damaged",
  "Damaged Packaging",
  "Expiry Issue",
  "Damaged Return"
].map((name) => ({
  name,
  count:
    name === "Damaged Return"
      ? damagedReturnCount
      : commonIssueCounts[name] || 0
}));

const maxQualityIssueCount = Math.max(
  1,
  ...qualityIssueChartData.map((item) => item.count)
);

const filteredInspectionResults = inspectionResults.filter((result) => {
    const isReturn =
      result.inspectionType === "Return" ||
      result.result === "Return Completed";

  if (resultMode === "normal" && isReturn) {
    return false;
  }

  if (resultMode === "return" && !isReturn) {
    return false;
  }

  const searchText = resultSearch.trim().toLowerCase();

  const matchesSearch =
    String(result.orderId || "").toLowerCase().includes(searchText) ||
    String(result.customer || "").toLowerCase().includes(searchText) ||
    String(result.product || "").toLowerCase().includes(searchText);

  const matchesStatus =
    resultStatusFilter === "All" ||
    result.result === resultStatusFilter ||
    (
      resultStatusFilter === "Passed" &&
      [
        "Passed (After Recheck)",
        "Passed (After Reject)"
      ].includes(result.result)
    );

  return matchesSearch && matchesStatus;
});

const totalResultPages = Math.max(
  1,
  Math.ceil(filteredInspectionResults.length / resultRowsPerPage)
);

const currentResultPage = Math.min(
  resultPage,
  totalResultPages
);

const resultStartIndex =
  (currentResultPage - 1) * resultRowsPerPage;

const paginatedInspectionResults = [...filteredInspectionResults]
  .sort(
    (a, b) =>
      new Date(b.inspectedAt || 0) -
      new Date(a.inspectedAt || 0)
  )
  .slice(
    resultStartIndex,
    resultStartIndex + resultRowsPerPage
  );

const generateReport = (action) => {
  const pdf = new jsPDF("landscape", "mm", "a4");

  const reports = {
    dashboard: {
      title: "QC Dashboard",
      head: ["Category", "Total"],
      rows: [
        ["Pending Inspection", waitingInspectionCount],
        ["Inspecting", inspectingCount],
        ["Passed", passedInspectionResults],
        ["Rejected", rejectedInspectionResults],
        ["Recheck Required", recheckRequiredCount],
        ["Pass Rate", `${inspectionPassRate}%`],
        ...qualityIssueChartData.map((item) => [
          item.name,
          item.count
        ])
      ]
    },

    pending: {
      title: {
        All: "All Pending Inspection Orders",
        Pending: "Waiting Inspection",
        Inspecting: "Inspecting",
        Recheck: "Recheck Required",
        Priority: "Priority Inspection"
      }[pendingReportType],

      head: [
        "Order ID",
        "Customer",
        "Product",
        "Quantity",
        "QC Status"
      ],

      rows: qcOrders
        .filter((order) => {
          if (pendingReportType === "All") {
            return true;
          }

          if (pendingReportType === "Priority") {
            return priorityOrders.some(
              (item) => item.Order_ID === order.Order_ID
            );
          }

          return order.QC_Status === pendingReportType;
        })
        .map((order) => [
          order.Order_ID,
          order.Customer_Name || order.Customer || "-",
          (order.items || [])
            .map((item) => item.Product_Name)
            .join(", "),
          (order.items || []).reduce(
            (total, item) => total + Number(item.Quantity || 0),
            0
          ),
          order.QC_Status
        ])
    },

    results: {
      title: {
        All: "All Inspection Results",
        Passed: "Passed Inspection Results",
        Rejected: "Rejected Inspection Results",
        Recheck: "Recheck Inspection Results",
        Return: "Return Inspection Results"
      }[resultReportType],

      head: [
        "Order ID",
        "Customer",
        "Product",
        "Qty",
        "Result",
        "Remarks"
      ],

      rows: inspectionResults
      .filter((item) =>
        resultReportType === "Return"
          ? item.result === "Return Completed"
          : item.result !== "Return Completed" &&
            (
              resultReportType === "All" ||
              item.result === resultReportType ||
              (
                resultReportType === "Passed" &&
                [
                  "Passed (After Recheck)",
                  "Passed (After Reject)"
                ].includes(item.result)
              )
            )
      )
      .map((item) => [
        item.orderId,
        item.customer,
        item.product,
        item.qty,
        item.result,
        item.result === "Return Completed"
          ? item.returnRemarks || "-"
          : item.remarks
      ])
    },

    qualityHistory: {
      title:
        activeHistoryCard === "Issues"
          ? "Quality Issues"
          : "Quality History",

      head: [
        "Date",
        "Order ID",
        "Product",
        "Result",
        "Quality Issue",
        "QC Inspector"
      ],

      rows: (
        ["All", "Passed", "Issues"].includes(activeHistoryCard)
          ? filteredQualityHistory
          : qualityHistory
      ).map((item) => [
        item.date && !Number.isNaN(new Date(item.date).getTime())
          ? new Date(item.date).toLocaleString("en-GB")
          : "-",
        item.orderId,
        item.product,
        item.result,
        getQualityIssueDisplay(item),
        item.inspector
      ])
    }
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
    rowPageBreak: "avoid",
    startY: 49,
    head: [report.head],
    body: report.rows,
    theme: "grid",
    headStyles: {
      fillColor: [117, 70, 93],
      textColor: [255, 255, 255]
    },
    alternateRowStyles: {
      fillColor: [248, 244, 246]
    },
    styles: {
      fontSize: 10,
      cellPadding: 4
    }
  });

  const filename =
    `KasyTrack 360_QC_${report.title.replaceAll(" ", "_")}_${new Date().toLocaleDateString("en-CA")}.pdf`;

  if (action === "download") {
    pdf.save(filename);
  } else {
    window.open(pdf.output("bloburl"), "_blank");
  }

  setShowReportMenu(false);
};

const renderReportButton = () => (
  <div className="qc-report-wrapper">

    <button
      className="qc-header-report-btn"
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
      <div className="qc-report-menu">

        {activePage === "pending" && (
          <div className="qc-report-options">

            <strong>Select Report Type</strong>

            {[
              { value: "All", label: "All Orders" },
              { value: "Pending", label: "Waiting Inspection" },
              { value: "Inspecting", label: "Inspecting" },
              { value: "Recheck", label: "Recheck Required" },
              { value: "Priority", label: "Priority Inspection" }
            ].map((option) => (
              <label key={option.value}>
                <input
                  type="radio"
                  name="pendingReportType"
                  value={option.value}
                  checked={pendingReportType === option.value}
                  onChange={() =>
                    setPendingReportType(option.value)
                  }
                />

                <span>{option.label}</span>
              </label>
            ))}

          </div>
        )}

        {activePage === "results" && (
          <div className="qc-report-options">

            <strong>Select Report Type</strong>

            {[

              { value: "All", label: "All Results" },
              { value: "Passed", label: "Passed" },
              { value: "Rejected", label: "Rejected" },
              { value: "Recheck", label: "Recheck" },
              { value: "Return", label: "Return Inspection" }

            ].map((option) => (
              
              <label key={option.value}>
                <input
                  type="radio"
                  name="resultReportType"
                  value={option.value}
                  checked={resultReportType === option.value}
                  onChange={() =>
                    setResultReportType(option.value)
                  }
                />

                <span>{option.label}</span>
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


const handleCompleteReturnInspection = async () => {
  if (!selectedReturnInspection || isSavingReturn) return;

  setIsSavingReturn(true);

  try {
    const orderRef = doc(
      db,
      "orders",
      selectedReturnInspection.Order_ID
    );

    const inventorySnapshot = await getDocs(
      collection(db, "inventory")
    );

    const inventory = inventorySnapshot.docs.map((d) => ({
      ...d.data(),
      id: d.id,
    }));

    const normalize = (value) =>
      String(value || "").trim().toUpperCase();

    await runTransaction(db, async (transaction) => {
      const orderSnapshot = await transaction.get(orderRef);

      if (!orderSnapshot.exists()) {
        throw new Error("Order not found.");
      }

      const order = orderSnapshot.data();

      if (
        order.Delivery_Status !== "Returned" ||
        !["Pending", "Inspecting"].includes(
          order.Return_QC_Status
        )
      ) {
        throw new Error("Return inspection is already completed or invalid.");
      }

      const alreadyDeducted =
        Boolean(order.Delivered_At) ||
        order.Stock_Status === "Deducted";

      if (
        !alreadyDeducted &&
        order.Stock_Status !== "Reserved"
      ) {
        throw new Error("Order has no active stock reservation.");
      }

      const originalItems = order.items?.length
        ? order.items
        : [order];

      if (
        originalItems.length !== returnInspectionItems.length ||
        originalItems.length === 0
      ) {
        throw new Error("Order items have changed.");
      }

      const stockChanges = new Map();

      for (let i = 0; i < originalItems.length; i++) {
        const original = originalItems[i];
        const item = returnInspectionItems[i];

        const qty = Number(original.Quantity);
        const damaged = Number(item.Damaged_Quantity);
        const good = qty - damaged;

        if (
          normalize(original.Product_Code) !==
            normalize(item.Product_Code) ||
          normalize(original.Product_Name) !==
            normalize(item.Product_Name) ||
          qty !== Number(item.Quantity) ||
          !Number.isSafeInteger(qty) ||
          qty <= 0 ||
          !Number.isSafeInteger(damaged) ||
          damaged < 0 ||
          damaged > qty
        ) {
          throw new Error("Invalid inspection quantity or product.");
        }

        const code = normalize(item.Product_Code);
        const name = normalize(item.Product_Name);

        const matches = inventory.filter((product) =>
          code
            ? normalize(product.Product_Code) === code
            : normalize(product.Product_Name) === name
        );

        if (matches.length !== 1) {
          throw new Error(
            "Inventory product missing or ambiguous: " +
            item.Product_Name
          );
        }

        const product = matches[0];

        const previous = stockChanges.get(product.id) || {
          quantity: 0,
          damaged: 0,
          good: 0,
        };

        stockChanges.set(product.id, {
          quantity: previous.quantity + qty,
          damaged: previous.damaged + damaged,
          good: previous.good + good,
        });
      }

      const stockUpdates = [];

      // READ ALL INVENTORY DOCUMENTS FIRST
      for (const [productId, change] of stockChanges) {
        const productRef = doc(
          db,
          "inventory",
          productId
        );

        const snapshot = await transaction.get(productRef);

        if (
          !snapshot.exists() ||
          snapshot.data().Is_Deleted
        ) {
          throw new Error("Inventory product unavailable.");
        }

        const product = snapshot.data();

        const current = Number(product.Current_Stock);
        const reserved = Number(product.Reserved_Stock || 0);

        if (
          !Number.isSafeInteger(current) ||
          !Number.isSafeInteger(reserved) ||
          current < reserved ||
          reserved < 0
        ) {
          throw new Error("Invalid inventory balance.");
        }

        if (
          !alreadyDeducted &&
          reserved < change.quantity
        ) {
          throw new Error(
            "Insufficient reserved stock: " +
            product.Product_Name
          );
        }

        const newCurrent = alreadyDeducted
          ? current + change.good
          : current - change.damaged;

        const newReserved = alreadyDeducted
          ? reserved
          : reserved - change.quantity;

        const newAvailable = newCurrent - newReserved;

        if (
          newCurrent < 0 ||
          newReserved < 0 ||
          newAvailable < 0
        ) {
          throw new Error("Invalid stock balance.");
        }

        stockUpdates.push({
          productRef,
          product,
          current,
          newCurrent,
          newReserved,
          newAvailable,
        });
      }

      // UPDATE INVENTORY AND STOCK HISTORY
      for (const stock of stockUpdates) {
        transaction.update(stock.productRef, {
          Current_Stock: stock.newCurrent,
          Reserved_Stock: stock.newReserved,
          Available_Stock: stock.newAvailable,
          Last_Updated: serverTimestamp(),
        });

        if (stock.newCurrent !== stock.current) {
          recordStockHistory(
            transaction,
            stock.product,
            stock.current,
            stock.newCurrent,
            alreadyDeducted
              ? "Stock Return"
              : "Damaged Return",
            "qc001"
          );
        }
      }

      const inspectedAt = new Date().toISOString();

      // SAVE RETURN INSPECTION RESULT
      transaction.update(orderRef, {
        Return_QC_Status: "Completed",
        Return_QC_Items: returnInspectionItems,
        Return_QC_Remarks: returnRemarks.trim(),
        Return_QC_Completed_At: inspectedAt,
        Return_QC_Inspector: "qc001",
        Return_QC_Viewed: true,
        Stock_Status: "Return Completed",
      });

      const inspectionRef = doc(
        collection(db, "qc_inspections")
      );

      transaction.set(inspectionRef, {
        Order_ID: order.Order_ID,
        Customer_Name: order.Customer_Name || "-",
        items: originalItems,
        Inspection_Type: "Return",
        QC_Result: "Return Completed",
        QC_Inspected_At: inspectedAt,
        Inspector: "qc001",
        Return_QC_Items: returnInspectionItems,
        Return_QC_Remarks: returnRemarks.trim(),
      });
    });

    setSelectedReturnInspection(null);
    setReturnInspectionItems([]);
    setReturnRemarks("");

    alert("Return inspection completed successfully.");

  } catch (error) {
    console.error("Return inspection error:", error);
    alert(error.message || "Failed to complete return inspection.");

  } finally {
    setIsSavingReturn(false);
  }
};


  return (


    <div className="qc-layout">

      {/* =========================
          SIDEBAR
      ========================== */}

      <aside className="qc-sidebar">
        <div>
          <h2 className="qc-brand">KasyTrack 360</h2>

          <nav>

            <a
              className={
                activePage === "dashboard"
                  ? "qc-active"
                  : ""
              }
              onClick={() => setActivePage("dashboard")}
            >
              Dashboard
            </a>

            <a
              className={
                activePage === "pending"
                  ? "qc-active"
                  : ""
              }
              onClick={() => {
                setFromDashboard(false);
                handleOpenPendingInspection();
              }}
            >
              <span>Pending Inspection</span>

              {newQCOrderCount > 0 && activePage !== "pending" && (
                <span className="qc-notification-badge">
                  {newQCOrderCount}
                </span>
              )}
            </a>

            <a
                className={
                    activePage === "results"
                    ? "qc-active"
                    : ""
                }
                onClick={() => {
                  setFromDashboard(false);
                  setActivePage("results");
                }}
                >
                Inspection Results
                </a>

            <a
                className={
                    activePage === "qualityHistory"
                    ? "qc-active"
                    : ""
                }
                onClick={() => {
                  setFromDashboard(false);
                  setActivePage("qualityHistory");
                }}
                >
                Quality History
                </a>
          </nav>
        </div>

        <button
          className="qc-logout"
          onClick={onLogout}
        ><h2>Logout</h2>
          
        </button>
      </aside>


      {/* =========================
          MAIN CONTENT
      ========================== */}

      <main
        className={`qc-main ${
          activePage === "pending" && !selectedInspection
            ? "qc-pending-mode"
            : activePage === "results"
            ? "qc-results-mode"
            : activePage === "qualityHistory"
            ? "qc-history-mode"
            : ""
        }`}
      >

        {/* =========================
            DASHBOARD
        ========================== */}

        {activePage === "dashboard" && (
          <>
            <div className="qc-topbar qc-dashboard-header">

              <div className="qc-header-date">
                <svg
                  width="19"
                  height="19"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <rect x="3" y="5" width="18" height="16" rx="2" />
                  <path d="M16 3v4M8 3v4M3 10h18" />
                </svg>

                <div>
                  <strong>
                    {new Date().toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "long",
                      year: "numeric"
                    })}
                  </strong>

                  <p>
                    {new Date().toLocaleDateString("en-GB", {
                      weekday: "long"
                    })}
                  </p>
                </div>
              </div>

              <svg
                className="qc-header-wave"
                viewBox="0 0 1200 100"
                preserveAspectRatio="none"
              >
                <path
                  d="M0 65 Q300 -20 600 55 T1200 25 V100 H0 Z"
                  fill="white"
                  opacity="0.16"
                />
                <path
                  d="M0 85 Q300 15 650 75 T1200 45 V100 H0 Z"
                  fill="white"
                  opacity="0.13"
                />
              </svg>

              <div className="qc-dashboard-heading">
                <h1>QC Dashboard</h1>
                <p>Welcome back, QC !</p>
              </div>


              <div className="qc-profile">
                {renderReportButton()}

                <div className="qc-profile-circle">
                  Q
                </div>

                <div>
                  <strong>QC</strong>
                  <p>qc001</p>
                </div>

              </div>

            </div>


            {/* SUMMARY */}

            <div className="qc-summary-grid qc-dashboard-summary">

              {[
                {
                  label: "Pending Inspection",
                  count: waitingInspectionCount,
                  icon: "◷",
                  color: "#D9A64D",
                  status: "Pending"
                },
                {
                  label: "Inspecting",
                  count: inspectingCount,
                  icon: "⌕",
                  color: "#91677C",
                  status: "Inspecting"
                },
                {
                  label: "Recheck Required",
                  count: recheckRequiredCount,
                  icon: "↻",
                  color: "#D9A64D",
                  status: "Recheck"
                },
                {
                  label: "Priority Inspection",
                  count: priorityInspectionCount,
                  icon: "!",
                  color: "#C96B7D",
                  status: "Priority"
                }
              ].map((card) => (
                <button
                  type="button"
                  key={card.label}
                  className="qc-card qc-dashboard-card"
                  onClick={() => {
                    setFromDashboard(true);
                    setPendingSearch("");

                    setShowPriorityOnly(card.status === "Priority");

                    setPendingStatusFilter(
                      card.status === "Priority" ? "All" : card.status
                    );

                    handleOpenPendingInspection();
                  }}
                >
                  <div>
                    <p>{card.label}</p>
                    <h2>{card.count}</h2>
                  </div>

                  <div
                    className="qc-dashboard-card-icon"
                    style={{
                      color: card.color,
                      background: `${card.color}20`
                    }}
                  >
                    {card.icon}
                  </div>
                </button>
              ))}

            </div>

            {/* INSPECTION CHARTS */}

            <div className="qc-dashboard-grid qc-visual-grid">

              <div
                className="qc-panel qc-performance-panel"
                onClick={() => {
                  setFromDashboard(true);
                  setResultSearch("");
                  setResultStatusFilter("All");
                  setActivePage("results");
                }}
                title="View Inspection Results"
              >

                <h3>Inspection Performance</h3>

                <div className="qc-performance-content">

                  <div
                    className="qc-performance-donut"
                    style={{
                      background: completedInspectionCount > 0
                        ? `conic-gradient(
                            #75465D 0% ${inspectionPassRate}%,
                            #C96B7D ${inspectionPassRate}% 100%
                          )`
                        : "#F1E6EB"
                    }}
                  >
                    <div className="qc-donut-center">
                      <strong>{inspectionPassRate}%</strong>
                      <span>Pass Rate</span>
                    </div>
                  </div>

                  <div className="qc-performance-legend">

                    <div>
                      <span>
                        <i style={{ background: "#75465D" }} />
                        Passed
                      </span>
                      <strong>{passedInspectionResults}</strong>
                    </div>

                    <div>
                      <span>
                        <i style={{ background: "#C96B7D" }} />
                        Rejected
                      </span>
                      <strong>{rejectedInspectionResults}</strong>
                    </div>

                    <div className="qc-performance-total">
                      <span>Total Results</span>
                      <strong>{completedInspectionCount}</strong>
                    </div>

                  </div>

                </div>

              </div>

              <div className="qc-panel qc-status-chart-panel">

                <h3>Inspection Status</h3>

                <div className="qc-status-chart">

                  {inspectionStatusData.map((item) => (
                    <div className="qc-chart-row" key={item.name}>

                      <span>{item.name}</span>

                      <div className="qc-chart-track">
                        <div
                          className="qc-chart-fill"
                          style={{
                            width: `${item.count / maxInspectionCount * 100}%`,
                            background: item.color
                          }}
                          title={`${item.name}: ${item.count}`}
                        />
                      </div>

                      <strong>{item.count}</strong>

                    </div>
                  ))}

                </div>

              </div>

            </div>


            {/* QUALITY ISSUES CHART */}

            <div className="qc-panel qc-quality-chart-panel">

              <div className="qc-quality-chart-header">
                <h3>Quality Issues</h3>

                <button
                  className="qc-quality-details-btn"
                  onClick={() => {
                    setFromDashboard(true);
                    setHistorySearch("");
                    setHistoryResultFilter("All");
                    setHistoryIssueFilter("All");
                    setActivePage("qualityHistory");
                  }}
                >
                  Details
                </button>
              </div>

              <div className="qc-quality-chart">

                {qualityIssueChartData.map((item) => (
                  <div className="qc-quality-column" key={item.name}>

                    <div className="qc-quality-bar-area">

                      <div
                        className="qc-quality-bar"
                        style={{
                          height: `${item.count / maxQualityIssueCount * 100}%`,
                          background:
                            item.count > 0 &&
                            item.count === maxQualityIssueCount
                              ? "#75465D"
                              : "#CDA8B9"
                        }}
                        title={`${item.name}: ${item.count}`}
                      >
                        <strong>{item.count}</strong>
                      </div>

                    </div>

                    <span>{item.name}</span>

                  </div>
                ))}

              </div>

            </div>

          </>
        )}


        {/* =========================
            PENDING INSPECTION
        ========================== */}

        {activePage === "pending" && (
          <>

          {fromDashboard && (
            <button
              className="qc-back-dashboard-btn"
              onClick={() => {
                setFromDashboard(false);
                setActivePage("dashboard");
              }}
            >
              <svg
                width="36"
                height="30"
                viewBox="0 0 36 30"
                fill="none"
                stroke="currentColor"
                strokeWidth="4.5"
                strokeLinecap="butt"
                strokeLinejoin="miter"
              >
                <path d="M34 15H4M4 15L11 8M4 15L11 22" />
              </svg>
            </button>
          )}
            <div className="qc-topbar">

              <div>
                <h1>Pending Inspection</h1>
              </div>


              <div className="qc-profile">
               {renderReportButton()}

                <div className="qc-profile-circle">
                  Q
                </div>

                <div>
                  <strong>QC</strong>
                  <p>qc001</p>
                </div>

              </div>

            </div>


            {/* SUMMARY */}

            <div className="qc-summary-grid qc-pending-summary">

              {[
                {
                  label: "All Orders",
                  count: qcOrders.length,
                  subtitle: "Total QC orders",
                  color: "qc-pink",
                  status: "All"
                },
                {
                  label: "Waiting Inspection",
                  count: waitingInspectionCount,
                  subtitle: "Pending QC",
                  color: "qc-pink",
                  status: "Pending"
                },
                {
                  label: "Inspecting",
                  count: inspectingCount,
                  subtitle: "In progress",
                  color: "qc-blue",
                  status: "Inspecting"
                },
                {
                  label: "Recheck Required",
                  count: recheckRequiredCount,
                  subtitle: "Needs reinspection",
                  color: "qc-yellow",
                  status: "Recheck"
                },
                {
                  label: "Priority Inspection",
                  count: priorityInspectionCount,
                  subtitle: "Urgent attention",
                  color: "qc-red",
                  status: "Priority"
                }
              ].map((card) => (
                <button
                  type="button"
                  key={card.status}
                  className={`qc-card qc-pending-card ${
                    (card.status === "Priority"
                      ? showPriorityOnly
                      : !showPriorityOnly &&
                        pendingStatusFilter === card.status)
                      ? "active"
                      : ""
                  }`}
                  onClick={() => {
                    setPendingSearch("");
                    setShowPriorityOnly(card.status === "Priority");
                    setPendingStatusFilter(
                      card.status === "Priority" ? "All" : card.status
                    );
                  }}
                >
                  <p>{card.label}</p>
                  <h2>{card.count}</h2>

                  <span className={card.color}>
                    {card.subtitle}
                  </span>
                </button>
              ))}

            </div>


            {/* INSPECTION TABLE */}

              
            <div className="qc-section-header qc-inspection-header">
              <div>
                <h3>
                  {inspectionMode === "normal"
                    ? "Orders Awaiting Inspection"
                    : "Returned Orders Awaiting Inspection"}
                </h3>
              </div>

              <div className="qc-inspection-toggle">
                <button
                  type="button"
                  className={inspectionMode === "normal" ? "active" : ""}
                  onClick={() => {
                    setInspectionMode("normal");
                    setPendingPage(1);
                    setPendingSearch("");
                    setPendingStatusFilter("All");
                    setShowPriorityOnly(false);
                    setSelectedInspection(null);
                  }}
                >
                  Normal
                </button>

                
                <button
                  type="button"
                  className={inspectionMode === "return" ? "active" : ""}
                  onClick={() => {
                    setInspectionMode("return");
                    setPendingPage(1);
                    setPendingSearch("");
                    setPendingStatusFilter("All");
                    setShowPriorityOnly(false);
                    setSelectedInspection(null);
                  }}
                >
                  Return ({returnOrders.length})
                </button>

              </div>
            </div>



              <div className="qc-pending-filters">

                <input
                  type="text"
                  placeholder="Search Order ID, Customer or Product..."
                  value={pendingSearch}
                  onChange={(e) => setPendingSearch(e.target.value)}
                />

                <select
                  value={showPriorityOnly ? "Priority" : pendingStatusFilter}
                  onChange={(e) => {
                    const value = e.target.value;

                    setShowPriorityOnly(value === "Priority");
                    setPendingStatusFilter(
                      value === "Priority" ? "All" : value
                    );
                  }}
                >
                  <option value="All">All Inspection Status</option>

                  <option value="Pending">
                    {inspectionMode === "return"
                      ? "Waiting Return QC"
                      : "Waiting QC"}
                  </option>

                  <option value="Inspecting">Inspecting</option>

                  {inspectionMode === "normal" && (
                    <>
                      <option value="Recheck">Recheck</option>
                      <option value="Priority">Priority Inspection</option>
                    </>
                  )}
                </select>

              </div>

              {inspectionMode === "normal" ? (
              <div className="qc-panel qc-pending-table-panel">

                <table
                  className={`qc-pending-table ${
                    showPriorityOnly ? "qc-priority-table" : ""
                  }`}
                >

                  <thead>

                  <tr>
                    <th>Sent to QC</th>
                    <th>Order ID</th>
                    <th>Customer</th>
                    <th>Product</th>
                    <th>Qty</th>
                    <th>Operator</th>
                    <th>Inspection Status</th>

                    {showPriorityOnly && (
                      <th>Priority Reason</th>
                    )}

                    <th>Action</th>
                  </tr>

                </thead>


                <tbody>
                  {paginatedQCOrders.map((order) => (
                      <tr key={order.Order_ID}>

                        <td>
                          {order.Sent_To_QC_At
                            ? new Date(order.Sent_To_QC_At).toLocaleString("en-GB")
                            : "-"}
                        </td>

                        <td>{order.Order_ID}</td>

                      <td>
                        {order.Customer_Name || order.Customer || "-"}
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

                      <td>Operator 01</td>

                      <td>
                        <span
                          className={
                            order.QC_Status === "Recheck"
                              ? "qc-status qc-yellow-status"
                              : order.QC_Status === "Inspecting"
                              ? "qc-status qc-blue-status"
                              : "qc-status qc-yellow-status"
                          }
                        >
                          {order.QC_Status === "Recheck"
                            ? "Recheck Required"
                            : order.QC_Status === "Inspecting"
                            ? "Inspecting"
                            : "Waiting QC"}
                        </span>
                      </td>

                      {showPriorityOnly && (
                        <td>
                          {order.QC_Status === "Recheck" ? (
                            <span className="qc-status qc-red-status">
                              Recheck Required
                            </span>
                          ) : (
                            <span className="qc-status qc-yellow-status">
                              Overdue - 48 Hours
                            </span>
                          )}
                        </td>
                      )}

                      <td>
                        <button
                          className="qc-action-btn"
                          onClick={async () => {
                            try {
                              const isRecheck = order.QC_Status === "Recheck";
                              setSelectedProductIndex(0);

                              if (isRecheck && Array.isArray(order.QC_Checklist)) {
                                const previousChecklists = {};

                                order.QC_Checklist.forEach((checklist, index) => {
                                  previousChecklists[index] = {
                                    ...emptyProductChecklist(),
                                    ...checklist,
                                  };
                                });

                                setProductChecklists(previousChecklists);
                              } else {
                                setProductChecklists({});
                              }

                              setProductInspectionResults({});
                              setShowRejectReason(false);

                              if (isRecheck && order.QC_Checklist) {
                                setInspectionChecklist({
                                  correctProduct:
                                    order.QC_Checklist.correctProduct || false,
                                  correctQuantity:
                                    order.QC_Checklist.correctQuantity || false,
                                  productConditionGood:
                                    order.QC_Checklist.productConditionGood || false,
                                  packagingGood:
                                    order.QC_Checklist.packagingGood || false,
                                  expiryDateValid:
                                    order.QC_Checklist.expiryDateValid || false,
                                });

                                setRecheckNote("");
                              } else {
                                setInspectionChecklist({
                                  correctProduct: false,
                                  correctQuantity: false,
                                  productConditionGood: false,
                                  packagingGood: false,
                                  expiryDateValid: false,
                                });

                                setRecheckNote("");
                              }

                              await updateDoc(
                                doc(db, "orders", order.Order_ID),
                                {
                                  QC_Status: "Inspecting",
                                  QC_Inspecting_At: new Date().toISOString(),
                                }
                              );

                              setQcOrders((prevOrders) =>
                                prevOrders.map((item) =>
                                  item.Order_ID === order.Order_ID
                                    ? {
                                        ...item,
                                        QC_Status: "Inspecting",
                                      }
                                    : item
                                )
                              );

                              setSelectedInspection({
                                orderId: order.Order_ID,
                                customer:
                                  order.Customer_Name ||
                                  order.Customer ||
                                  "-",

                                product:
                                  order.items && order.items.length > 0
                                    ? order.items
                                        .map((item) => item.Product_Name)
                                        .join(", ")
                                    : "-",

                                qty: order.items
                                  ? order.items.reduce(
                                      (total, item) =>
                                        total + Number(item.Quantity || 0),
                                      0
                                    )
                                  : 0,
                                items: order.items || [],

                                operator: "Operator 01",

                                isRecheck: isRecheck,

                                previousOutcome:
                                  order.QC_Previous_Outcome ||
                                  (order.QC_Rejected_At ? "Rejected" : null),

                                previousRecheckNote:
                                  order.QC_Recheck_Note || "",

                                previousRejectedProducts:
                                 order.QC_Rejected_Products || [], 
                                previousRejectReason:
                                 order.QC_Reject_Note || "",
                                operatorCorrectionNote:
                                 order.Operator_Correction_Note || "",
                              });

                            } catch (error) {
                              console.error(
                                "Error starting QC inspection:",
                                error
                              );
                            }
                          }}
                        >
                          {order.QC_Status === "Recheck" ? "Recheck" : "Inspect"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>

              </table>

              <div className="qc-pending-pagination">

                <span>
                  Showing{" "}
                  {filteredQCOrders.length === 0
                    ? 0
                    : pendingStartIndex + 1}
                  {"–"}
                  {Math.min(
                    pendingStartIndex + pendingRowsPerPage,
                    filteredQCOrders.length
                  )}
                  {" of "}
                  {filteredQCOrders.length} orders
                </span>

                <div className="qc-pending-page-controls">

                  <button
                    disabled={currentPendingPage === 1}
                    onClick={() =>
                      setPendingPage(currentPendingPage - 1)
                    }
                  >
                    {"<"}
                  </button>

                  <span>
                    {currentPendingPage} / {totalPendingPages}
                  </span>

                  <button
                    disabled={currentPendingPage === totalPendingPages}
                    onClick={() =>
                      setPendingPage(currentPendingPage + 1)
                    }
                  >
                    {">"}
                  </button>

                </div>

              </div>

            
            </div>
          ) : (
            <div className="qc-panel qc-pending-table-panel">

              <table className="qc-pending-table">
                <thead>
                  <tr>
                    <th>Returned At</th>
                    <th>Order ID</th>
                    <th>Customer</th>
                    <th>Product</th>
                    <th>Qty</th>
                    <th>Operator</th>
                    <th>Inspection Status</th>
                    <th>Action</th>
                  </tr>
                </thead>

                <tbody>
                  {paginatedReturnOrders.map((order) => (
                    <tr key={order.Order_ID}>

                      <td>
                        {order.Delivery_Updated_At
                          ? new Date(
                              order.Delivery_Updated_At
                            ).toLocaleString("en-GB")
                          : "-"}
                      </td>

                      <td>{order.Order_ID}</td>

                      <td>
                        {order.Customer_Name || order.Customer || "-"}
                      </td>

                      <td>
                        {(order.items || []).map((item, index) => (
                          <div key={index} style={{ marginBottom: "8px" }}>
                            {item.Product_Name || "-"}
                          </div>
                        ))}
                      </td>

                      <td>
                        {(order.items || []).map((item, index) => (
                          <div key={index} style={{ marginBottom: "8px" }}>
                            {item.Quantity || 0}
                          </div>
                        ))}
                      </td>

                      <td>Operator 01</td>

                      <td>
                        <span className={
                          order.Return_QC_Status === "Inspecting"
                            ? "qc-status qc-blue-status"
                            : "qc-status qc-yellow-status"
                        }>
                          {order.Return_QC_Status === "Inspecting"
                            ? "Inspecting"
                            : "Waiting Return QC"}
                        </span>
                      </td>

                      <td>
                        
                      <button
                        className="qc-action-btn"
                        onClick={() => {
                          const items = order.items?.length
                            ? order.items
                            : [order];

                          setSelectedReturnInspection(order);

                          setReturnInspectionItems(
                            items.map((item) => ({
                              Product_Code: item.Product_Code || "",
                              Product_Name: item.Product_Name || "",
                              Quantity: Number(item.Quantity || 0),
                              Damaged_Quantity: 0,
                              Good_Quantity: Number(item.Quantity || 0),
                            }))
                          );

                          setReturnRemarks("");
                        }}
                      >
                        Inspect Return
                      </button>

                      </td>

                    </tr>
                  ))}

                  {paginatedReturnOrders.length === 0 && (
                    <tr>
                      <td colSpan={8} style={{ textAlign: "center" }}>
                        No returned orders awaiting inspection.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              <div className="qc-pending-pagination">
                <span>
                  Showing{" "}
                  {filteredReturnOrders.length === 0
                    ? 0
                    : returnStartIndex + 1}
                  {"–"}
                  {Math.min(
                    returnStartIndex + pendingRowsPerPage,
                    filteredReturnOrders.length
                  )}
                  {" of "}
                  {filteredReturnOrders.length} orders
                </span>

                <div className="qc-pending-page-controls">
                  <button
                    disabled={currentReturnPage === 1}
                    onClick={() =>
                      setPendingPage(currentReturnPage - 1)
                    }
                  >
                    {"<"}
                  </button>

                  <span>
                    {currentReturnPage} / {totalReturnPages}
                  </span>

                  <button
                    disabled={currentReturnPage === totalReturnPages}
                    onClick={() =>
                      setPendingPage(currentReturnPage + 1)
                    }
                  >
                    {">"}
                  </button>
                </div>
              </div>

            </div>
          )}
          </>
        )}


        {selectedReturnInspection && (
          <div className="qc-return-overlay">
            <div className="qc-return-modal">

              <div className="qc-return-header">
                <h2>Return Inspection</h2>

                <button
                  className="qc-return-close"
                  onClick={() => setSelectedReturnInspection(null)}
                >
                  ×
                </button>
              </div>

              <div className="qc-return-info">
                <div>
                  <span>Order ID</span>
                  <strong>
                    {selectedReturnInspection.Order_ID}
                  </strong>
                </div>

                <div>
                  <span>Customer</span>
                  <strong>
                    {selectedReturnInspection.Customer_Name || "-"}
                  </strong>
                </div>
              </div>

              <h3>Returned Product Inspection</h3>

              <table className="qc-return-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Qty</th>
                    <th>Good</th>
                    <th>Damaged</th>
                  </tr>
                </thead>

                <tbody>
                  {returnInspectionItems.map((item, index) => (
                    <tr key={index}>
                      <td>{item.Product_Name}</td>

                      <td>{item.Quantity}</td>

                      <td className="qc-return-good">
                        {item.Good_Quantity}
                      </td>

                      <td>
                        <select
                          value={item.Damaged_Quantity}
                          onChange={(e) => {
                            const damaged = Number(e.target.value);

                            setReturnInspectionItems((previous) =>
                              previous.map((product, i) =>
                                i === index
                                  ? {
                                      ...product,
                                      Damaged_Quantity: damaged,
                                      Good_Quantity:
                                        product.Quantity - damaged,
                                    }
                                  : product
                              )
                            );
                          }}
                        >
                          {Array.from(
                            { length: item.Quantity + 1 },
                            (_, quantity) => (
                              <option key={quantity} value={quantity}>
                                {quantity}
                              </option>
                            )
                          )}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="qc-return-remarks">
                <label>Inspection Remarks</label>

                <textarea
                  value={returnRemarks}
                  onChange={(e) => setReturnRemarks(e.target.value)}
                  placeholder="Enter remarks about returned products..."
                  rows={3}
                />
              </div>

              <div className="qc-return-summary">
                <h3>Stock Update Summary</h3>

                <div className="qc-return-good">
                  <span>Good Condition</span>

                  <strong>
                    {returnInspectionItems.reduce(
                      (total, item) => total + item.Good_Quantity,
                      0
                    )} units
                  </strong>
                </div>

                <div className="qc-return-damaged">
                  <span>Damaged — Stock Deduction</span>

                  <strong>
                    {returnInspectionItems.reduce(
                      (total, item) => total + item.Damaged_Quantity,
                      0
                    )} units
                  </strong>
                </div>
              </div>

              <div className="qc-return-footer">
                <button
                  className="qc-return-cancel"
                  onClick={() => setSelectedReturnInspection(null)}
                >
                  Cancel
                </button>

                <button
                  className="qc-return-complete"
                  onClick={handleCompleteReturnInspection}
                  disabled={isSavingReturn}
                >
                  {isSavingReturn
                    ? "Saving..."
                    : "Complete Return Inspection"}
                </button>
              </div>

            </div>
          </div>
        )}


        {selectedInspection && (

          <div
            ref={inspectionFormRef}
            className="qc-panel qc-inspection-panel"
          >

            <div className="qc-inspect-heading">

            <button
              className="qc-inspect-back"
              onClick={() => {
                setSelectedInspection(null);
                setShowRejectReason(false);
              }}
            >
              <svg
                width="36"
                height="30"
                viewBox="0 0 36 30"
                fill="none"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M34 15H4M4 15L11 8M4 15L11 22" />
              </svg>
            </button>

            <h2>Inspection Checklist</h2>

          </div>


    {/* ORDER INFORMATION */}

    {(selectedInspection.items || []).length > 1 && (
      <div style={{ marginBottom: "20px" }}>
        <label
          style={{
            display: "block",
            fontWeight: "600",
            marginBottom: "8px",
          }}
        >
          Select Product to Inspect
        </label>

        <select
          value={selectedProductIndex}
          onChange={(e) =>
            setSelectedProductIndex(Number(e.target.value))
          }
          style={{
            width: "100%",
            padding: "12px",
            borderRadius: "8px",
            border: "1px solid #ddd",
          }}
        >
          {(selectedInspection.items || []).map((item, index) => (
            <option key={index} value={index}>
              {item.Product_Name || "Unknown Product"}
            </option>
          ))}
        </select>
      </div>
    )}
    
    <div className="qc-inspection-info">

      <div>
        <span>Order ID</span>
        <strong>{selectedInspection.orderId}</strong>
      </div>

      <div>
        <span>Customer</span>
        <strong>{selectedInspection.customer}</strong>
      </div>

      <div className="qc-inspection-products">
        <div className="qc-products-header">
          <span>Product</span>
          <span>Qty</span>
        </div>

        {(selectedInspection.items || []).map((item, index) => (
          <div className="qc-products-row" key={index}>
            <span>{item.Product_Name || "-"}</span>
            <strong>{item.Quantity || 0}</strong>
          </div>
        ))}
      </div>

      <div>
        <span>Operator</span>
        <strong>{selectedInspection.operator}</strong>
      </div>

    </div>

    {selectedInspection.isRecheck && (
      <div className="qc-previous-recheck-note">
        <strong>Previous Recheck Note</strong>
        <p>
          {selectedInspection.previousRecheckNote || "-"}
        </p>
      </div>
    )}

    {selectedInspection.isRecheck &&
      selectedInspection.previousRejectedProducts?.length > 0 && (
        <div className="qc-previous-recheck-note">
          <strong>Previously Rejected Products</strong>

          {selectedInspection.previousRejectedProducts.map((product, index) => (
            <p key={index}>
              {product.Product_Name} — Qty: {product.Quantity}
            </p>
          ))}
        </div>
      )}

      {selectedInspection.isRecheck && (
        <div className="qc-previous-recheck-note">
          <strong>Operator Correction Note</strong>

          <p>
            {selectedInspection.operatorCorrectionNote ||
              "No correction note provided."}
          </p>
        </div>
      )}

      {selectedInspection.isRecheck && (
        <div className="qc-previous-recheck-note">
          <strong>Previous Rejection Reason</strong>

          <p>
            {selectedInspection.previousRejectReason ||
              "No previous rejection reason recorded."}
          </p>
        </div>
      )}

    {/* CHECKLIST */}

      <div className="qc-inspect-workspace">

        <div className="qc-inspect-checklist-panel">

          <h3>Inspection Checklist</h3>

          <div className="qc-current-product">
            <span>
              Product {selectedProductIndex + 1} of {selectedInspection.items.length}
            </span>

            <h4>{currentProduct?.Product_Name}</h4>

            <p>Quantity: {currentProduct?.Quantity}</p>
          </div>

          <div className="qc-checklist-grid">
      {[
        ["correctProduct", "Correct Product"],
        ["correctQuantity", "Correct Quantity"],
        ["productConditionGood", "Product Condition Good"],
        ["packagingGood", "Packaging Good"],
        ["expiryDateValid", "Expiry Date Valid"],
      ].map(([field, label]) => (
        <label key={field}>
          <input
            type="checkbox"
            checked={
              productChecklists[selectedProductIndex]?.[field] || false
            }
            onChange={(e) =>
              updateProductChecklist(field, e.target.checked)
            }
          />
          <span>{label}</span>
        </label>
      ))}
    </div>

    <div style={{ marginTop: "20px", marginBottom: "20px" }}>

      <div className="qc-save-product-row">

        <div className="qc-product-navigation">

        <button
          type="button"
          disabled={selectedProductIndex === 0}
          onClick={() =>
            setSelectedProductIndex((prev) => prev - 1)
          }
        >
          {"<"} Previous
        </button>

        <button
          type="button"
          disabled={
            selectedProductIndex ===
            selectedInspection.items.length - 1
          }
          onClick={() =>
            setSelectedProductIndex((prev) => prev + 1)
          }
        >
          Next {">"}
        </button>

      </div>

        <button
          type="button"
          className="qc-save-product-btn"
          onClick={handleContinueProduct}
        >
          {selectedProductIndex === selectedInspection.items.length - 1
            ? "Save Product"
            : "Save & Next"}
        </button>
      </div>

      {/* PRODUCT INSPECTION PROGRESS */}
      </div>
        </div>

        <div className="qc-inspect-progress-panel">

          <h3>Inspection Progress</h3>

          <div
            className="qc-inspect-donut"
            style={{
              background: `conic-gradient(
                #91677C ${
                  (Object.keys(productInspectionResults).length /
                    Math.max(1, selectedInspection.items.length)) * 100
                }%,
                #F0E3EA 0
              )`
            }}
          >
            <div className="qc-inspect-donut-center">
              <strong>
                {Math.round(
                  (Object.keys(productInspectionResults).length /
                    Math.max(1, selectedInspection.items.length)) * 100
                )}%
              </strong>
              <span>Completed</span>
            </div>
          </div>

          <p className="qc-inspect-progress-count">
            {Object.keys(productInspectionResults).length} /{" "}
            {selectedInspection.items.length} Products Inspected
          </p>

          <h4>Product List</h4>

      <div style={{ marginBottom: "15px" }}>
        {selectedInspection.items.map((item, index) => {
          const result = productInspectionResults[index]?.result;

          return (
            <div
              key={index}
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: "10px",
                marginBottom: "6px",
                borderRadius: "8px",
                background: "#f9f9f9",
              }}
            >
              <span>{item.Product_Name || "-"}</span>

              <strong
                style={{
                  color:
                    result === "Passed"
                      ? "green"
                      : result === "Rejected"
                      ? "red"
                      : "#999",
                }}
              >
                {result || "Not Inspected"}
              </strong>
            </div>
          );
        })}
      </div>

    {/* INSPECTION ACTION */}

    <div className="qc-inspection-actions">
      <button
        type="button"
        className="qc-pass-btn"
        style={{ width: "100%" }}
        onClick={async () => {
          if (!selectedInspection) return;

          const items = selectedInspection.items || [];

          if (items.length === 0) {
            alert("No products found in this order.");
            return;
          }

          const allProductsInspected = items.every(
            (_, index) => productInspectionResults[index]
          );

          if (!allProductsInspected) {
            alert("Please complete inspection for all products first.");
            return;
          }

          const productResults = items.map(
            (_, index) => productInspectionResults[index]
          );

          const failedProducts = productResults.filter(
            (product) => product.result === "Rejected"
          );

          const hasRejectedProducts = failedProducts.length > 0;

          const finalResult = hasRejectedProducts
            ? "Rejected"
            : selectedInspection.isRecheck
            ? "Passed (After Recheck)"
            : "Passed";

          const inspectedAt = new Date().toISOString();

          const checklistData = productResults.map(
            (product) => product.checklist
          );

          const rejectedProductData = failedProducts.map((product) => ({
            Product_Name: product.productName,
            Quantity: Number(product.quantity || 0),
            Rejection_Reasons: product.rejectionReasons || [],
          }));

          try {
            const orderRef = doc(
              db,
              "orders",
              selectedInspection.orderId
            );

            const inspectionData = {
              Order_ID: selectedInspection.orderId,
              Customer_Name: selectedInspection.customer,
              items,
              QC_Result: finalResult,
              QC_Inspected_At: inspectedAt,
              QC_Reject_Note: hasRejectedProducts
                ? failedProducts
                    .map(
                      (product) =>
                        `${product.productName}: ${(product.rejectionReasons || []).join(", ")}`
                    )
                    .join("; ")
                : "",
              QC_Rejected_Products: rejectedProductData,
              QC_Product_Inspections: productResults,
              QC_Checklist: checklistData,
              Inspector: "QC 01",
            };

            if (hasRejectedProducts) {
              await updateDoc(orderRef, {
                QC_Status: "Rejected",
                QC_Result: "Rejected",
                Order_Status: "Rejected by QC",
                QC_Reject_Note: inspectionData.QC_Reject_Note,
                QC_Rejected_At: inspectedAt,
                QC_Rejected_Products: rejectedProductData,
                QC_Product_Inspections: productResults,
                QC_Checklist: checklistData,
              });
            } else {
              await updateDoc(orderRef, {
                QC_Status: "Approved",
                QC_Result: finalResult,
                Order_Status: "QC Approved",
                Delivery_Status: "Pending Delivery",
                QC_Product_Inspections: productResults,
                QC_Final_Checklist: checklistData,
                QC_Completed_At: inspectedAt,
              });
            }

            await addDoc(
              collection(db, "qc_inspections"),
              inspectionData
            );

            setQcOrders((prevOrders) =>
              prevOrders.filter(
                (order) =>
                  order.Order_ID !== selectedInspection.orderId
              )
            );

            setInspectionStatuses((prev) => ({
              ...prev,
              [selectedInspection.orderId]: finalResult,
            }));

            setSelectedInspection(null);
            setRecheckNote("");
            setProductChecklists({});
            setProductInspectionResults({});
            setSelectedProductIndex(0);

            alert(
              hasRejectedProducts
                ? "Order rejected and sent back to Operator."
                : "Order passed QC inspection successfully."
            );
          } catch (error) {
            console.error("Error completing QC inspection:", error);
            alert("Failed to save QC inspection. Please try again.");
          }
        }}
      >
          Complete Inspection
          </button>
        </div>

        </div>
        </div>

        </div>
        )}

        {/* =========================
            INSPECTION RESULTS
        ========================== */}

        {activePage === "results" && (
        <>
          {fromDashboard && (
            <button
              className="qc-back-dashboard-btn"
              onClick={() => {
                setFromDashboard(false);
                setActivePage("dashboard");
              }}
            >
              <svg
                width="36"
                height="30"
                viewBox="0 0 36 30"
                fill="none"
                stroke="currentColor"
                strokeWidth="3.5"
                strokeLinecap="butt"
                strokeLinejoin="miter"
              >
                <path d="M34 15H4M4 15L11 8M4 15L11 22" />
              </svg>
            </button>
          )}

            <div className="qc-topbar">

            <div>
                <h1>Inspection Results</h1>

            </div>


            <div className="qc-profile">
              {renderReportButton()}

                <div className="qc-profile-circle">
                Q
                </div>

                <div>
                <strong>QC</strong>
                <p>qc001</p>
                </div>

            </div>

            </div>


            {/* SUMMARY */}

            <div className="qc-summary-grid qc-results-summary">

              {[
                {
                  label: "Total Inspected",
                  count: totalInspectionResults,
                  subtitle: "All inspection records",
                  color: "#75465D",
                  status: "All"
                },
                {
                  label: "Passed",
                  count: passedInspectionResults,
                  subtitle: "Quality checks passed",
                  color: "#16A34A",
                  status: "Passed"
                },
                {
                  label: "Rejected",
                  count: rejectedInspectionResults,
                  subtitle: "Failed quality checks",
                  color: "#DC2626",
                  status: "Rejected"
                },
                {
                  label: "Recheck",
                  count: recheckInspectionResults,
                  subtitle: "Requires reinspection",
                  color: "#D97706",
                  status: "Recheck"
                }
              ].map((card) => (
                <button
                  type="button"
                  key={card.status}
                  className={`qc-card qc-pending-card ${
                    (
                      resultStatusFilter === card.status ||
                      (
                        card.status === "Passed" &&
                        resultStatusFilter === "Passed (After Recheck)"
                      )
                    ) ? "active" : ""
                  }`}
                  onClick={() => {
                    setResultSearch("");
                    setResultStatusFilter(card.status);
                  }}
                >
                  <p>{card.label}</p>
                  <h2>{card.count}</h2>

                  <span style={{ color: card.color }}>
                    {card.subtitle}
                  </span>
                </button>
              ))}

            </div>


            {/* RESULT TABLE */}

            <div className="qc-section-header qc-inspection-header">
              <div>
                <h3>
                  {resultMode === "normal"
                    ? "Inspection Records"
                    : "Return Inspection Records"}
                </h3>
              </div>

              <div className="qc-inspection-toggle">
                <button
                  type="button"
                  className={resultMode === "normal" ? "active" : ""}
                  onClick={() => {
                    setResultMode("normal");
                    setResultPage(1);
                    setResultSearch("");
                    setResultStatusFilter("All");
                    setSelectedResult(null);
                  }}
                >
                  Normal
                </button>

                <button
                  type="button"
                  className={resultMode === "return" ? "active" : ""}
                  onClick={() => {
                    setResultMode("return");
                    setResultPage(1);
                    setResultSearch("");
                    setResultStatusFilter("All");
                    setSelectedResult(null);
                  }}
                >
                  Return
                </button>
              </div>
            </div>


            <div className="qc-result-filters">

              <input
                type="text"
                placeholder="Search Order ID, Customer or Product..."
                value={resultSearch}
                onChange={(e) => setResultSearch(e.target.value)}
              />

              <select
                value={resultStatusFilter}
                onChange={(e) => setResultStatusFilter(e.target.value)}
              >
                <option value="All">All Results</option>
                <option value="Passed">Passed</option>
                <option value="Passed (After Recheck)">Passed (After Recheck)</option>
                <option value="Passed (After Reject)">Passed (After Reject)</option>
                <option value="Rejected">Rejected</option>
                <option value="Recheck">Recheck</option>
              </select>

            </div>

           <div className="qc-panel qc-results-table-panel">

            <div className="qc-results-table-scroll">
             <table className="qc-results-table">

                <thead>

                <tr>
                    <th>Inspected At</th>
                    <th>Order ID</th>
                    <th>Customer</th>
                    <th>Product</th>
                    <th>Qty</th>
                    <th>Result</th>
                    <th>Remarks</th>
                    <th>Action</th>
                </tr>

                </thead>


                <tbody>

                  {paginatedInspectionResults.map((result, index) => (
                    <tr key={`${result.orderId}-${index}`}>

                      <td>
                        {result.inspectedAt &&
                        !Number.isNaN(new Date(result.inspectedAt).getTime())
                          ? new Date(result.inspectedAt).toLocaleString("en-GB", {
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                              hour12: true,
                            })
                          : "-"}
                      </td>

                      <td>{result.orderId}</td>
                      <td>{result.customer}</td>
                      <td>{result.product}</td>
                      <td>{result.qty}</td>

                      <td>
                        <span
                          className={
                            result.result === "Recheck"
                              ? "qc-status qc-yellow-status"
                              : [
                                  "Passed",
                                  "Passed (After Recheck)",
                                  "Passed (After Reject)"
                                ].includes(result.result)
                              ? "qc-status qc-green-status"
                              : "qc-status qc-red-status"
                          }
                        >
                          {result.result}
                        </span>
                      </td>

                      <td>{result.remarks}</td>

                      <td>
                        <button
                          className="qc-action-btn"
                          onClick={() => setSelectedResult(result)}
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}

                </tbody>

            </table>
              </div>

              <div className="qc-pending-pagination">

              <span>
                Showing{" "}
                {filteredInspectionResults.length === 0
                  ? 0
                  : resultStartIndex + 1}
                {"–"}
                {Math.min(
                  resultStartIndex + resultRowsPerPage,
                  filteredInspectionResults.length
                )}
                {" of "}
                {filteredInspectionResults.length} records
              </span>

              <div className="qc-pending-page-controls">

                <button
                  disabled={currentResultPage === 1}
                  onClick={() =>
                    setResultPage(currentResultPage - 1)
                  }
                >
                  {"<"}
                </button>

                <span>
                  {currentResultPage} / {totalResultPages}
                </span>

                <button
                  disabled={currentResultPage === totalResultPages}
                  onClick={() =>
                    setResultPage(currentResultPage + 1)
                  }
                >
                  {">"}
                </button>

              </div>

            </div>

            </div>
        </>
        )}

        {/* =========================
            QUALITY HISTORY
        ========================== */}
        

        {activePage === "qualityHistory" && (
        <>

          {fromDashboard && (
            <button
              className="qc-back-dashboard-btn"
              aria-label="Back to Dashboard"
              onClick={() => {
                setFromDashboard(false);
                setActivePage("dashboard");
              }}
            >
              <svg
                width="36"
                height="30"
                viewBox="0 0 36 30"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="butt"
                strokeLinejoin="miter"
              >
                <path d="M34 15H4M4 15L11 8M4 15L11 22" />
              </svg>
            </button>
          )}
          
            {activeHistoryCard !== "overview" && (
              <button
                className="qc-back-dashboard-btn"
                title="Back to Quality History"
                onClick={() => {
                  setActiveHistoryCard("overview");
                  setShowRecurringDetails(false);
                }}
              >
                <svg
                  width="36"
                  height="30"
                  viewBox="0 0 36 30"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M34 15H4M4 15L11 8M4 15L11 22" />
                </svg>
              </button>
            )}

            <div className="qc-topbar">

            <div>
                <h1>
                  {activeHistoryCard === "overview"
                    ? "Quality History"
                    : activeHistoryCard === "Recurring"
                    ? "Recurring Issues"
                    : "Quality Records"}
                </h1>
            </div>


            <div className="qc-profile">
              {renderReportButton()}

                <div className="qc-profile-circle">
                Q
                </div>

                <div>
                <strong>QC</strong>
                <p>qc001</p>
                </div>

            </div>

            </div>


            {/* SUMMARY */}

            {activeHistoryCard === "overview" && (

            <div className="qc-history-performance">

              <div className="qc-history-performance-info">

                <h3>Quality Performance</h3>
                <p>Overall inspection performance</p>

                <div className="qc-history-performance-track">

                <div
                  style={{
                    width: `${historyPassRate}%`,
                    background: "#75465D"
                  }}
                >
                  <span className="qc-performance-tooltip">
                    Passed: {totalPassed} records
                    ({historyPassRate.toFixed(1)}%)
                  </span>
                </div>

                <div
                  style={{
                    width: `${historyIssueRate}%`,
                    background: "#C96B7D"
                  }}
                >
                  <span className="qc-performance-tooltip">
                    Quality Issues: {totalIssues} records
                    ({historyIssueRate.toFixed(1)}%)
                  </span>
                </div>

                {historyOtherRate > 0 && (
                  <div
                    style={{
                      width: `${historyOtherRate}%`,
                      background: "#C9C2C6"
                    }}
                  >
                    <span className="qc-performance-tooltip">
                      Other: {totalInspections - totalPassed - totalIssues} records
                      ({historyOtherRate.toFixed(1)}%)
                    </span>
                  </div>
                )}

              </div>

                <div className="qc-history-performance-legend">

                  <span>
                    <i style={{ background: "#75465D" }} />
                    Passed
                  </span>

                  <span>
                    <i style={{ background: "#C96B7D" }} />
                    Quality Issues
                  </span>

                  {historyOtherRate > 0 && (
                    <span>
                      <i style={{ background: "#C9C2C6" }} />
                      Other
                    </span>
                  )}

                </div>

              </div>

              <div className="qc-history-gauge">

                <svg viewBox="0 0 200 125">

                  <path
                    d="M20 100 A80 80 0 0 1 180 100"
                    fill="none"
                    stroke="#E5D5DD"
                    strokeWidth="14"
                    strokeLinecap="round"
                  />

                  <path
                    d="M20 100 A80 80 0 0 1 180 100"
                    fill="none"
                    stroke="#75465D"
                    strokeWidth="14"
                    strokeLinecap="round"
                    pathLength="100"
                    strokeDasharray={`${historyPassRate} 100`}
                  />

                  <text
                    x="100"
                    y="85"
                    textAnchor="middle"
                    fontSize="30"
                    fontWeight="700"
                    fill="#482335"
                  >
                    {historyPassRate.toFixed(1)}%
                  </text>

                  <text
                    x="100"
                    y="106"
                    textAnchor="middle"
                    fontSize="12"
                    fill="#777"
                  >
                    Pass Rate
                  </text>

                </svg>

              </div>

            </div>

          )}

            
            {showRecurringDetails && (
              <div className="qc-panel" style={{ marginBottom: "24px" }}>

              <div className="qc-section-header">

                <h3>Recurring Quality Issues</h3>

              </div>

                {recurringIssueList.length > 0 ? (
                  <table>
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Repeated Issue</th>
                        <th>Orders Affected</th>
                      </tr>
                    </thead>

                    <tbody>
                      {recurringIssueList.map((item) => (
                        <tr key={`${item.productName}-${item.issue}`}>
                          <td>{item.productName}</td>
                          <td>{item.issue}</td>
                          <td>{item.count} Orders</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p style={{ marginTop: "16px" }}>
                    No recurring quality issues detected.
                  </p>
                )}
              </div>
            )}


            {/* MOST PROBLEMATIC PRODUCT */}

            {activeHistoryCard === "overview" && (
             <>

           <div
              className="qc-panel qc-problem-product"
              ref={problematicProductRef}
            >

            <div className="qc-problem-visual-heading">

            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#F2C3A0"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 3 2 20h20L12 3Z" />
              <path d="M12 9v4M12 17h.01" />
            </svg>

            <h3>Most Problematic Product</h3>

            <button
              className="qc-product-ranking-btn"
              onClick={() => {
                if (showProductRankings) {
                  closeProductRankings();
                } else {
                  setShowProductRankings(true);
                }
              }}
            >
              {showProductRankings
                ? "Hide Rankings"
                : "View Product Rankings"}

              <span>{showProductRankings ? "⌃" : "›"}</span>
            </button>

          </div>

            <div className="qc-problem-visual-content">

              <div className="qc-problem-visual-info">

                {mostProblematicProducts.length > 0 ? (
                  mostProblematicProducts.map(([productName], index) => (
                    <h2 key={productName}>
                      {mostProblematicProducts.length > 1
                        ? `${index + 1}. ${productName}`
                        : productName}
                    </h2>
                  ))
                ) : (
                  <h2>No quality issues detected</h2>
                )}

                <div className="qc-problem-main-issue">

                  <svg
                    width="25"
                    height="25"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#F2C3A0"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  >
                    <rect x="3" y="5" width="18" height="16" rx="2" />
                    <path d="M7 3v4M17 3v4M3 10h18M9 13l6 5M15 13l-6 5" />
                  </svg>

                  <div>
                    <span>Main Quality Issue</span>
                    <strong>{mostCommonIssue}</strong>
                  </div>

                </div>

              </div>

              <div className="qc-problem-visual-bars">

                <div>

                  <div className="qc-problem-visual-label">
                    <span style={{ color: "#F4C5CE" }}>
                      Rejected
                    </span>
                    <strong>
                      {mostProblematicRejectedCount} Orders
                    </strong>
                  </div>

                  <div className="qc-problem-visual-track">
                    <div
                      style={{
                        width: `${mostProblematicRejectedCount / maxProblematicCount * 100}%`,
                        background: "#E394A6"
                      }}
                    />
                  </div>

                </div>

                <div>

                  <div className="qc-problem-visual-label">
                    <span style={{ color: "#C4E5D3" }}>
                      Passed After Recheck
                    </span>
                    <strong>
                      {mostProblematicRecheckPassedCount} Orders
                    </strong>
                  </div>

                  <div className="qc-problem-visual-track">
                    <div
                      style={{
                        width: `${mostProblematicRecheckPassedCount / maxProblematicCount * 100}%`,
                        background: "#8CC5A6"
                      }}
                    />
                  </div>

                </div>

              </div>

            </div>

          </div>


            {showProductRankings && (

            <div
              className="qc-panel qc-product-ranking-panel"
              ref={productRankingRef}
            >

              <div className="qc-product-ranking-header">

              <h3>Problematic Product Rankings</h3>

              <div className="qc-ranking-header-actions">

                <select
                  value={productRankingLimit}
                  onChange={(e) =>
                    setProductRankingLimit(Number(e.target.value))
                  }
                >
                  <option value={3}>Top 3</option>
                  <option value={5}>Top 5</option>
                  <option value={10}>Top 10</option>
                </select>

                <button
                  className="qc-ranking-close-btn"
                  onClick={closeProductRankings}
                  title="Close Rankings"
                  aria-label="Close Rankings"
                >
                  ×
                </button>

              </div>

            </div>

              <table className="qc-product-ranking-table">

                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Product</th>
                    <th>Main Quality Issue</th>
                    <th>Rejected Orders</th>
                  </tr>
                </thead>

                <tbody>

                  {problematicProductRankings.length === 0 ? (

                    <tr>
                      <td colSpan={4}>
                        No problematic products found
                      </td>
                    </tr>

                  ) : (

                    paginatedProductRankings.map((product, index) => (

                        <tr key={product.productName}>

                          <td>
                            <span className="qc-product-rank-number">
                              {String(rankingStartIndex + index + 1).padStart(2, "0")}
                            </span>
                          </td>

                          <td>{product.productName}</td>

                          <td>{product.mainIssue}</td>

                          <td>
                            <span className="qc-product-rejected-count">
                              {product.rejectedCount}
                            </span>
                          </td>

                        </tr>

                      ))

                  )}

                </tbody>

              </table>
              
                  <div className="qc-pending-pagination">

                  <span>
                    Showing{" "}
                    {limitedProductRankings.length === 0
                      ? 0
                      : rankingStartIndex + 1}
                    {" - "}
                    {Math.min(
                      rankingStartIndex + productRankingRowsPerPage,
                      limitedProductRankings.length
                    )}
                    {" of "}
                    {limitedProductRankings.length} products
                  </span>

                  <div className="qc-pending-page-controls">

                    <button
                      disabled={currentRankingPage === 1}
                      onClick={() =>
                        setProductRankingPage(currentRankingPage - 1)
                      }
                    >
                      &lt;
                    </button>

                    <span>
                      {currentRankingPage} / {totalRankingPages}
                    </span>

                    <button
                      disabled={currentRankingPage >= totalRankingPages}
                      onClick={() =>
                        setProductRankingPage(currentRankingPage + 1)
                      }
                    >
                      &gt;
                    </button>

                  </div>

                </div>

            </div>

          )}

           {/* HISTORY OVERVIEW */}

          <div className="qc-dashboard-grid qc-history-overview">

            <div className="qc-panel">

              <h3>Common Quality Issues</h3>

              <div className="qc-history-issue-bars">

                {[...qualityIssueChartData]
                  .sort((a, b) => b.count - a.count)
                  .map((item) => (

                    <div key={item.name}>

                      <div className="qc-history-issue-label">
                        <span>{item.name}</span>
                        <strong>{item.count}</strong>
                      </div>

                      <div className="qc-history-issue-track">
                        <div
                          className="qc-history-issue-fill"
                          style={{
                            width: `${item.count / maxQualityIssueCount * 100}%`
                          }}
                        />
                      </div>

                    </div>

                  ))}

              </div>

            </div>

            <div className="qc-panel qc-history-shortcuts">

            <h3>Quality Overview</h3>

            <div className="qc-history-overview-stats">

              <div className="qc-history-overview-stat">

                <svg
                  width="36"
                  height="36"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#75465D"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                >
                  <rect x="5" y="4" width="14" height="17" rx="2" />
                  <path d="M9 4V2h6v2M9 10h6M9 14h6M9 18h4" />
                </svg>

                <h2>{qualityHistory.length}</h2>
                <strong>Quality Records</strong>
              </div>

              <div className="qc-history-overview-stat">

                <svg
                  width="36"
                  height="36"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#D97706"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="m17 2 4 4-4 4" />
                  <path d="M3 11V9a3 3 0 0 1 3-3h15" />
                  <path d="m7 22-4-4 4-4" />
                  <path d="M21 13v2a3 3 0 0 1-3 3H3" />
                </svg>

                <h2 style={{ color: "#D97706" }}>
                  {recurringIssues}
                </h2>

                <strong>Recurring Issues</strong>

              </div>

            </div>

            <div className="qc-history-overview-actions">

              <button
                className="qc-history-details-btn"
                onClick={() => {
                  setActiveHistoryCard("All");
                  setShowRecurringDetails(false);
                  setHistorySearch("");
                  setHistoryResultFilter("All");
                  setHistoryIssueFilter("All");
                }}
              >
                View Records
              </button>

              <button
                className="qc-history-details-btn"
                onClick={() => {
                  setActiveHistoryCard("Issues");
                  setShowRecurringDetails(false);
                  setHistorySearch("");
                  setHistoryResultFilter("All");
                  setHistoryIssueFilter("All");
                  setHistoryPage(1);
                }}
              >
                View Issues
              </button>

            </div>

          </div>

          </div>

         </>
            
            )}

            {/* QUALITY HISTORY TABLE */}

            {["All", "Passed", "Issues"].includes(activeHistoryCard) && (

              <>

                <div className="qc-history-filters">

                  <input
                    type="text"
                    placeholder="Search Order ID, Product or Issue..."
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                  />

                  <select
                    value={historyResultFilter}
                    onChange={(e) => setHistoryResultFilter(e.target.value)}
                  >
                    <option value="All">All Results</option>
                    <option value="Passed">Passed</option>
                    <option value="Passed (After Recheck)">Passed (After Recheck)</option>
                    <option value="Passed (After Reject)">Passed (After Reject)</option>
                    <option value="Rejected">Rejected</option>
                    <option value="Recheck">Recheck</option>
                    <option value="Return Completed">Return Completed</option>
                  </select>

            <select
              value={historyIssueFilter}
              onChange={(e) => setHistoryIssueFilter(e.target.value)}
            >
              <option value="All">All Issue Types</option>
              <option value="Damaged Packaging">Damaged Packaging</option>
              <option value="Quantity Mismatch">Quantity Mismatch</option>
              <option value="Wrong Product">Wrong Product</option>
              <option value="Product Damaged">Product Damaged</option>
              <option value="Expiry Issue">Expiry Issue</option>
              <option value="Damaged Return">Damaged Return</option>
              <option value="Returned in Good Condition">Returned in Good Condition</option>
              <option value="No Issue">No Issue</option>
            </select>

          </div>

            <div className="qc-panel qc-history-records-panel">

             <table className="qc-history-table">

                <thead>

                <tr>
                    <th>Date</th>
                    <th>Order ID</th>
                    <th>Product</th>
                    <th>Operator</th>
                    <th>Result</th>
                    <th>Quality Issue</th>
                    <th>QC Inspector</th>
                    <th>Action</th>
                </tr>

                </thead>


                <tbody>

                  {paginatedQualityHistory.length > 0 ? (
                    paginatedQualityHistory.map((record, index) => (
                      <tr key={`${record.orderId}-${index}`}>
                        <td>
                          {record.date !== "-"
                            ? new Date(record.date).toLocaleDateString()
                            : "-"}
                        </td>

                        <td>{record.orderId}</td>

                        <td>{record.product}</td>

                        <td>{record.operator}</td>

                        <td>
                          <span
                            className={
                              record.result === "Recheck"
                                ? "qc-status qc-yellow-status"
                                : [
                                    "Passed",
                                    "Passed (After Recheck)",
                                    "Passed (After Reject)",
                                    "Return Completed"
                                  ].includes(record.result)
                                ? "qc-status qc-green-status"
                                : "qc-status qc-red-status"
                            }
                          >
                            {record.result}
                          </span>
                        </td>

                        <td>
                          <span
                            className={
                              record.result === "Passed"
                                ? "qc-issue-badge qc-issue-ok"
                                : "qc-issue-badge qc-issue-problem"
                            }
                          >
                            {getQualityIssueDisplay(record)}
                          </span>
                        </td>

                        <td>{record.inspector}</td>

                        <td>
                          <button
                            className="qc-action-btn"
                            onClick={() => {
                              const matchingResult = inspectionResults.find(
                                (item) => item.id === record.id
                              );

                              if (matchingResult) {
                                setSelectedResult(matchingResult);
                              }
                            }}
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="8" style={{ textAlign: "center" }}>
                       No matching quality records found.
                    </td>
                  </tr>
                )}
              </tbody>

            </table>

            <div className="qc-pending-pagination">

              <span>
                Showing{" "}
                {filteredQualityHistory.length === 0
                  ? 0
                  : historyStartIndex + 1}
                {" - "}
                {Math.min(
                  historyStartIndex + historyRowsPerPage,
                  filteredQualityHistory.length
                )}
                {" of "}
                {filteredQualityHistory.length} records
              </span>

              <div className="qc-pending-page-controls">

                <button
                  disabled={currentHistoryPage === 1}
                  onClick={() =>
                    setHistoryPage(currentHistoryPage - 1)
                  }
                >
                  {"<"}
                </button>

                <span>
                  {currentHistoryPage} / {totalHistoryPages}
                </span>

                <button
                  disabled={currentHistoryPage >= totalHistoryPages}
                  onClick={() =>
                    setHistoryPage(currentHistoryPage + 1)
                  }
                >
                  {">"}
                </button>

              </div>

              </div>

            </div>
            </>
        )}

      </>
      )}

      {/* =========================
          REPORTS
      ========================== */}

        {activePage === "reports" && (
        <>
            <div className="qc-topbar">

            <div>
                <h1>Quality Reports</h1>
                <p>
                Review overall quality performance and generate inspection reports
                </p>
            </div>

            <div className="qc-profile">
              {renderReportButton()}

                <div className="qc-profile-circle">
                Q
                </div>

                <div>
                <strong>QC</strong>
                <p>qc001</p>
                </div>

            </div>

            </div>


            {/* REPORT FILTERS */}

            <div className="qc-panel">

            <div className="qc-section-header">

                <div>
                <h3>Report Filter</h3>

                <p className="qc-section-subtitle">
                    Select a reporting period to review quality performance
                </p>
                </div>

            </div>

            <div className="qc-report-filters">

                <select>
                <option>This Month</option>
                <option>This Week</option>
                <option>Last Month</option>
                <option>Last 3 Months</option>
                </select>

                <select>
                <option>All Products</option>
                <option>Product AA</option>
                <option>Serum A</option>
                <option>Cleanser B</option>
                <option>Toner E</option>
                </select>

                <select>
                <option>All Results</option>
                <option>Passed</option>
                <option>Rejected</option>
                <option>Recheck</option>
                </select>

                <button className="qc-report-btn">
                Generate Report
                </button>

            </div>

            </div>


            {/* REPORT SUMMARY */}

            <div className="qc-summary-grid">

            <div className="qc-card">
                <p>Total Inspections</p>
                <h2>186</h2>

                <span className="qc-pink">
                This month
                </span>
            </div>

            <div className="qc-card">
                <p>Passed</p>
                <h2>154</h2>

                <span className="qc-green">
                82.8% pass rate
                </span>
            </div>

            <div className="qc-card">
                <p>Rejected</p>
                <h2>20</h2>

                <span className="qc-red">
                10.8% rejection rate
                </span>
            </div>

            <div className="qc-card">
                <p>Recheck</p>
                <h2>12</h2>

                <span className="qc-yellow">
                6.4% recheck rate
                </span>
            </div>

            </div>


            {/* PERFORMANCE OVERVIEW */}

            <div className="qc-dashboard-grid">

            <div className="qc-panel">

                <h3>Quality Performance</h3>

                <div className="qc-report-performance">

                <div className="qc-performance-item">

                    <div className="qc-performance-header">
                    <span>Pass Rate</span>
                    <strong>82.8%</strong>
                    </div>

                    <div className="qc-progress-bar">
                    <div
                        className="qc-progress-fill qc-progress-green"
                        style={{ width: "82.8%" }}
                    ></div>
                    </div>

                </div>


                <div className="qc-performance-item">

                    <div className="qc-performance-header">
                    <span>Rejection Rate</span>
                    <strong>10.8%</strong>
                    </div>

                    <div className="qc-progress-bar">
                    <div
                        className="qc-progress-fill qc-progress-red"
                        style={{ width: "10.8%" }}
                    ></div>
                    </div>

                </div>


                <div className="qc-performance-item">

                    <div className="qc-performance-header">
                    <span>Recheck Rate</span>
                    <strong>6.4%</strong>
                    </div>

                    <div className="qc-progress-bar">
                    <div
                        className="qc-progress-fill qc-progress-yellow"
                        style={{ width: "6.4%" }}
                    ></div>
                    </div>

                </div>

                </div>

            </div>


            <div className="qc-panel">

                <h3>Top Quality Issues</h3>

                <div className="qc-history-list">

                <div className="qc-history-item">

                    <div>
                    <strong>Damaged Packaging</strong>
                    <p>Most frequent issue</p>
                    </div>

                    <span className="qc-status qc-red-status">
                    12 Cases
                    </span>

                </div>


                <div className="qc-history-item">

                    <div>
                    <strong>Quantity Mismatch</strong>
                    <p>Incorrect quantity detected</p>
                    </div>

                    <span className="qc-status qc-yellow-status">
                    7 Cases
                    </span>

                </div>


                <div className="qc-history-item">

                    <div>
                    <strong>Wrong Product</strong>
                    <p>Incorrect product prepared</p>
                    </div>

                    <span className="qc-status qc-yellow-status">
                    5 Cases
                    </span>

                </div>


                <div className="qc-history-item">

                    <div>
                    <strong>Expiry Issue</strong>
                    <p>Product expiry requires attention</p>
                    </div>

                    <span className="qc-status qc-red-status">
                    3 Cases
                    </span>

                </div>

                </div>

            </div>

            </div>


            {/* PRODUCT PERFORMANCE */}

            <div className="qc-panel">

            <div className="qc-section-header">

                <div>
                <h3>Product Quality Performance</h3>

                <p className="qc-section-subtitle">
                    Compare inspection results and detected issues by product
                </p>
                </div>

            </div>

            <table>

                <thead>
                <tr>
                    <th>Product</th>
                    <th>Total Inspected</th>
                    <th>Passed</th>
                    <th>Rejected</th>
                    <th>Recheck</th>
                    <th>Quality Issues</th>
                    <th>Pass Rate</th>
                </tr>
                </thead>

                <tbody>

                <tr>
                    <td>Product AA</td>
                    <td>42</td>
                    <td>24</td>
                    <td>12</td>
                    <td>6</td>
                    <td>
                    <span className="qc-status qc-red-status">
                        18 Issues
                    </span>
                    </td>
                    <td>57.1%</td>
                </tr>


                <tr>
                    <td>Serum A</td>
                    <td>48</td>
                    <td>43</td>
                    <td>3</td>
                    <td>2</td>
                    <td>
                    <span className="qc-status qc-yellow-status">
                        5 Issues
                    </span>
                    </td>
                    <td>89.6%</td>
                </tr>


                <tr>
                    <td>Cleanser B</td>
                    <td>39</td>
                    <td>34</td>
                    <td>3</td>
                    <td>2</td>
                    <td>
                    <span className="qc-status qc-yellow-status">
                        5 Issues
                    </span>
                    </td>
                    <td>87.2%</td>
                </tr>


                <tr>
                    <td>Toner E</td>
                    <td>57</td>
                    <td>53</td>
                    <td>2</td>
                    <td>2</td>
                    <td>
                    <span className="qc-status qc-green-status">
                        4 Issues
                    </span>
                    </td>
                    <td>93.0%</td>
                </tr>

                </tbody>

            </table>

            </div>


            {/* EXPORT REPORT */}

            <div className="qc-panel">

            <div className="qc-report-export">

                <div>
                <h3>Export Quality Report</h3>

                <p className="qc-section-subtitle">
                    Download the generated quality inspection report
                </p>
                </div>

                <div className="qc-export-buttons">

                <button className="qc-export-btn">
                    Download PDF
                </button>

                <button className="qc-export-btn qc-export-secondary">
                    Download CSV
                </button>

                </div>

            </div>

            </div>

        </>
        )}

        {selectedResult && (
          <div
            className="qc-result-modal-overlay"
            onClick={() => setSelectedResult(null)}
          >
            <div
              className="qc-result-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Inspection Details"
              onClick={(e) => e.stopPropagation()}
            >

              <div className="qc-result-modal-header">
                <h2>
                  {selectedResult.result === "Return Completed"
                    ? "Return Inspection Details"
                    : "Inspection Details"}
                </h2>

                <button
                  className="qc-result-modal-x"
                  onClick={() => setSelectedResult(null)}
                >
                  ×
                </button>
              </div>

              <div className="qc-result-modal-order">
                <h3>{selectedResult.orderId}</h3>

                <span className={`qc-status ${
                  selectedResult.result.startsWith("Passed") ||
                  selectedResult.result === "Return Completed"
                    ? "qc-green-status"
                    : selectedResult.result === "Recheck"
                    ? "qc-yellow-status"
                    : "qc-red-status"
                }`}>
                  {selectedResult.result}
                </span>
              </div>

              <div className="qc-result-detail-grid">

                <div>
                  <label>Customer</label>
                  <strong>{selectedResult.customer}</strong>
                </div>

                <div>
                  <label>Inspected At</label>
                  <strong>
                    {!Number.isNaN(
                      new Date(selectedResult.inspectedAt).getTime()
                    )
                      ? new Date(
                          selectedResult.inspectedAt
                        ).toLocaleString("en-GB")
                      : "-"}
                  </strong>
                </div>

                <div>
                  <label>Inspected By</label>
                  <strong>{selectedResult.inspector}</strong>
                </div>

                <div>
                  <label>Total Quantity</label>
                  <strong>{selectedResult.qty} units</strong>
                </div>

              </div>

              <h3>
                {selectedResult.result === "Return Completed"
                  ? "Returned Product Inspection"
                  : "Product Inspection"}
              </h3>

              {selectedResult.result === "Return Completed" ? (
                <table className="qc-return-table">
                  <thead>
                    <tr>
                      <th>Product</th>
                      <th>Qty</th>
                      <th>Good</th>
                      <th>Damaged</th>
                    </tr>
                  </thead>

                  <tbody>
                    {(selectedResult.returnItems || []).map((item, index) => (
                      <tr key={index}>
                        <td>{item.Product_Name}</td>
                        <td>{item.Quantity}</td>

                        <td style={{ color: "#15803D", fontWeight: 600 }}>
                          {Number(item.Quantity) -
                            Number(item.Damaged_Quantity)}
                        </td>

                        <td style={{ color: "#DC2626", fontWeight: 600 }}>
                          {item.Damaged_Quantity}
                        </td>
                      </tr>
                    ))}

                    {!selectedResult.returnItems?.length && (
                      <tr>
                        <td colSpan={4}>Return details not recorded.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              ) : selectedResult.productInspections.length > 0 ? (
                selectedResult.productInspections.map((product, index) => (
                  <div className="qc-result-product-card" key={index}>

                    <div className="qc-result-product-heading">
                      <strong>{product.productName}</strong>
                      <span>Qty: {product.quantity}</span>
                    </div>

                    {[
                      ["correctProduct", "Correct Product"],
                      ["correctQuantity", "Correct Quantity"],
                      ["productConditionGood", "Product Condition"],
                      ["packagingGood", "Packaging Condition"],
                      ["expiryDateValid", "Expiry Date"]
                    ].map(([field, label]) => {
                      const checked = product.checklist?.[field];

                      return (
                        <div className="qc-result-checklist-row" key={field}>
                          <span>{label}</span>

                          <strong style={{
                            color: checked === true
                              ? "#16A34A"
                              : checked === false
                              ? "#DC2626"
                              : "#888888"
                          }}>
                            {checked === true
                              ? "✓ Passed"
                              : checked === false
                              ? "✕ Failed"
                              : "Not recorded"}
                          </strong>
                        </div>
                      );
                    })}

                  </div>
                ))
              ) : (
                <div className="qc-result-product-card">
                  <strong>{selectedResult.product}</strong>
                  <p>Checklist not recorded.</p>
                </div>
              )}

              <h3>Remarks</h3>

              <div className="qc-result-remarks">
                {selectedResult.result === "Return Completed"
                  ? selectedResult.returnRemarks || "-"
                  : selectedResult.remarks}
              </div>

              <div className="qc-result-modal-footer">
                <button onClick={() => setSelectedResult(null)}>
                  Close
                </button>
              </div>

            </div>
          </div>
        )}

      </main>

    </div>
  );
}

export default QCDashboard;