const { initializeApp, cert, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const fs = require("fs");

const serviceAccount = JSON.parse(fs.readFileSync("./firebase-service-account.json", "utf8"));

const app = initializeApp({
  credential: cert(serviceAccount),
  projectId: serviceAccount.project_id,
});

const db = getFirestore(app);
const uid = "trulexity-plus-test-1794145661278";

async function checkDailyUsage(uid) {
  const subDoc = await db.collection("userSubscriptions").doc(uid).get();
  const sub = subDoc.exists ? subDoc.data() : {};
  const planName = sub.status === "active" ? sub.planName : "Free";

  if (planName === "Premium" || planName === "Pro") {
    return { allowed: true, planName, unlimited: true };
  }

  const limits = { Free: 20, Plus: 250 };
  const dailyLimit = limits[planName] || 20;
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const ref = db.collection("dailyUsage").doc(uid);

  return db.runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    const data = doc.exists ? doc.data() : {};
    const count = data.date === today ? Number(data.count || 0) : 0;

    if (count >= dailyLimit) {
      return { allowed: false, planName, dailyLimit, used: count };
    }

    tx.set(ref, { date: today, count: count + 1, updatedAt: new Date() });
    return { allowed: true, planName, dailyLimit, used: count + 1 };
  });
}

async function runTests() {
  const subRef = db.collection("userSubscriptions").doc(uid);
  const usageRef = db.collection("dailyUsage").doc(uid);

  try {
    await subRef.set({ planName: "Plus", status: "active" });
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    await usageRef.set({ date: today, count: 249, updatedAt: new Date() });

    console.log("PLUS:", await checkDailyUsage(uid));
    console.log("PLUS:", await checkDailyUsage(uid));

    for (const planName of ["Premium", "Pro"]) {
      await subRef.set({ planName, status: "active" });
      console.log(planName + ":", await checkDailyUsage(uid));
    }
  } finally {
    await subRef.delete();
    await usageRef.delete();
    await deleteApp(app);
    console.log("Temporary test records cleaned up.");
  }
}

runTests().catch((error) => {
  console.error("TEST FAILED:", error);
  process.exitCode = 1;
});


