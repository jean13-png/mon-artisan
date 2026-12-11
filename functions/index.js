const crypto = require("node:crypto");
const admin = require("firebase-admin");
const { defineSecret, defineString } = require("firebase-functions/params");
const { HttpsError, onCall } = require("firebase-functions/v2/https");

admin.initializeApp();

const db = admin.firestore();
const fedapaySecretKey = defineSecret("FEDAPAY_SECRET_KEY");
const fedapayBaseUrl = defineString("FEDAPAY_BASE_URL", {
  default: "https://sandbox-api.fedapay.com/v1",
});

const FREE_SERVICES = 10;
const RECHARGE_AMOUNT = 1000;

function requireUid(request) {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Connectez-vous pour continuer.");
  }
  return request.auth.uid;
}

async function callFedaPay(path, method, body) {
  const response = await fetch(`${fedapayBaseUrl.value()}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${fedapaySecretKey.value()}`,
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  let payload;
  try {
    payload = await response.json();
  } catch (_) {
    throw new HttpsError("unavailable", "Réponse FedaPay invalide.");
  }

  if (!response.ok) {
    console.error("FedaPay API error", response.status);
    throw new HttpsError("unavailable", "FedaPay est momentanément indisponible.");
  }

  return payload.v1 || payload;
}

exports.createQuotaRecharge = onCall(
  { secrets: [fedapaySecretKey] },
  async (request) => {
    const uid = requireUid(request);
    const artisanRef = db.collection("artisans").doc(uid);
    const artisanSnapshot = await artisanRef.get();

    if (!artisanSnapshot.exists) {
      throw new HttpsError("not-found", "Profil artisan introuvable.");
    }

    const artisan = artisanSnapshot.data();
    if (Number(artisan.prestationsRestantes ?? FREE_SERVICES) > 0) {
      throw new HttpsError("failed-precondition", "Votre quota n’est pas épuisé.");
    }
    if (artisan.commandeEnCours) {
      throw new HttpsError("failed-precondition", "Terminez la commande en cours avant de recharger.");
    }

    const existingId = artisan.quotaRechargeTransactionId;
    if (existingId) {
      const existing = await db.collection("quotaRecharges").doc(existingId).get();
      if (existing.exists && existing.data().status === "pending") {
        return {
          transactionId: existingId,
          paymentUrl: existing.data().paymentUrl,
        };
      }
    }

    const requestId = crypto.randomUUID();
    await db.runTransaction(async (transaction) => {
      const current = await transaction.get(artisanRef);
      if (!current.exists) throw new HttpsError("not-found", "Profil artisan introuvable.");

      const data = current.data();
      if (Number(data.prestationsRestantes ?? FREE_SERVICES) > 0 || data.commandeEnCours) {
        throw new HttpsError("failed-precondition", "Recharge non disponible pour le moment.");
      }
      if (data.quotaRechargePendingRequestId || data.quotaRechargeTransactionId) {
        throw new HttpsError("already-exists", "Une recharge est déjà en cours.");
      }

      transaction.update(artisanRef, {
        quotaRechargePendingRequestId: requestId,
        quotaRechargeStartedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    });

    try {
      const user = await admin.auth().getUser(uid);
      const phone = String(artisan.telephone || user.phoneNumber || "").replace(/^\+?229/, "");
      const email = artisan.email || user.email;
      if (!email || !phone) {
        throw new HttpsError("failed-precondition", "Ajoutez un téléphone et un email à votre profil.");
      }

      const transactionData = await callFedaPay("/transactions", "POST", {
        description: "Recharge de 10 prestations Mon Artisan",
        amount: RECHARGE_AMOUNT,
        currency: { iso: "XOF" },
        customer: {
          email,
          phone_number: { number: phone, country: "BJ" },
        },
        custom_metadata: {
          purpose: "artisan_quota_recharge",
          artisanId: uid,
        },
      });

      const transactionId = String(transactionData.id || "");
      const paymentUrl = String(transactionData.url || "");
      if (!/^[A-Za-z0-9_-]+$/.test(transactionId) || !paymentUrl) {
        throw new HttpsError("unavailable", "FedaPay n’a pas fourni de lien de paiement.");
      }

      const rechargeRef = db.collection("quotaRecharges").doc(transactionId);
      await db.runTransaction(async (transaction) => {
        const current = await transaction.get(artisanRef);
        if (!current.exists || current.data().quotaRechargePendingRequestId !== requestId) {
          throw new HttpsError("aborted", "La demande de recharge a expiré.");
        }

        transaction.create(rechargeRef, {
          artisanId: uid,
          transactionId,
          amount: RECHARGE_AMOUNT,
          status: "pending",
          paymentUrl,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
        transaction.update(artisanRef, {
          quotaRechargePendingRequestId: null,
          quotaRechargeStartedAt: null,
          quotaRechargeTransactionId: transactionId,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      });

      return { transactionId, paymentUrl };
    } catch (error) {
      await db.runTransaction(async (transaction) => {
        const current = await transaction.get(artisanRef);
        if (current.exists && current.data().quotaRechargePendingRequestId === requestId) {
          transaction.update(artisanRef, {
            quotaRechargePendingRequestId: null,
            quotaRechargeStartedAt: null,
          });
        }
      });
      if (error instanceof HttpsError) throw error;
      console.error("Unable to create quota recharge", error);
      throw new HttpsError("internal", "Impossible de créer la recharge.");
    }
  },
);

exports.confirmQuotaRecharge = onCall(
  { secrets: [fedapaySecretKey] },
  async (request) => {
    const uid = requireUid(request);
    const transactionId = String(request.data?.transactionId || "");
    if (!/^[A-Za-z0-9_-]+$/.test(transactionId)) {
      throw new HttpsError("invalid-argument", "Identifiant de transaction invalide.");
    }

    const artisanRef = db.collection("artisans").doc(uid);
    const rechargeRef = db.collection("quotaRecharges").doc(transactionId);
    const rechargeSnapshot = await rechargeRef.get();
    if (!rechargeSnapshot.exists || rechargeSnapshot.data().artisanId !== uid) {
      throw new HttpsError("permission-denied", "Cette recharge ne vous appartient pas.");
    }
    if (rechargeSnapshot.data().status === "completed") {
      return { status: "completed", prestationsRestantes: FREE_SERVICES };
    }

    const transactionData = await callFedaPay(`/transactions/${transactionId}`, "GET");
    const status = String(transactionData.status || "").toLowerCase();
    if (!['approved', 'completed'].includes(status)) {
      if (["canceled", "cancelled", "declined", "failed", "refunded"].includes(status)) {
        await db.runTransaction(async (transaction) => {
          const [currentRecharge, artisanSnapshot] = await Promise.all([
            transaction.get(rechargeRef),
            transaction.get(artisanRef),
          ]);
          if (!currentRecharge.exists || currentRecharge.data().status === "completed") return;

          transaction.update(rechargeRef, { status: "failed" });
          if (artisanSnapshot.exists && artisanSnapshot.data().quotaRechargeTransactionId === transactionId) {
            transaction.update(artisanRef, {
              quotaRechargeTransactionId: null,
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            });
          }
        });
        return { status: "failed" };
      }
      return { status: "pending" };
    }

    const metadata = transactionData.custom_metadata || {};
    const currency = transactionData.currency?.iso;
    if (Number(transactionData.amount) !== RECHARGE_AMOUNT ||
        (currency && currency !== "XOF") ||
        metadata.purpose !== "artisan_quota_recharge" ||
        metadata.artisanId !== uid) {
      throw new HttpsError("failed-precondition", "Le paiement ne correspond pas à cette recharge.");
    }

    let remaining = FREE_SERVICES;
    await db.runTransaction(async (transaction) => {
      const [currentRecharge, artisanSnapshot] = await Promise.all([
        transaction.get(rechargeRef),
        transaction.get(artisanRef),
      ]);
      if (!currentRecharge.exists || currentRecharge.data().artisanId !== uid) {
        throw new HttpsError("permission-denied", "Cette recharge ne vous appartient pas.");
      }
      if (currentRecharge.data().status === "completed") return;
      if (!artisanSnapshot.exists) throw new HttpsError("not-found", "Profil artisan introuvable.");

      const artisan = artisanSnapshot.data();
      if (artisan.quotaRechargeTransactionId !== transactionId || artisan.commandeEnCours) {
        throw new HttpsError("failed-precondition", "La recharge ne peut pas être appliquée maintenant.");
      }
      if (Number(artisan.prestationsRestantes ?? 0) > 0) {
        throw new HttpsError("failed-precondition", "Le quota a déjà été rétabli.");
      }

      transaction.update(artisanRef, {
        prestationsRestantes: FREE_SERVICES,
        disponibilite: true,
        raisonIndisponibilite: null,
        quotaRechargeTransactionId: null,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
      transaction.update(rechargeRef, {
        status: "completed",
        completedAt: admin.firestore.FieldValue.serverTimestamp(),
      });
    });

    return { status: "completed", prestationsRestantes: remaining };
  },
);