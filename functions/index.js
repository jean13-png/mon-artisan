const crypto = require("node:crypto");
const admin = require("firebase-admin");
const { getAuth } = require("firebase-admin/auth");
const { FieldValue, Timestamp, getFirestore } = require("firebase-admin/firestore");
const { getMessaging } = require("firebase-admin/messaging");
const { defineSecret, defineString } = require("firebase-functions/params");
const { HttpsError, onCall } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const {
  onDocumentCreated,
  onDocumentDeleted,
  onDocumentUpdated,
} = require("firebase-functions/v2/firestore");

admin.initializeApp();

const db = getFirestore();
const fedapaySecretKey = defineSecret("FEDAPAY_SECRET_KEY");
const adminMfaEncryptionKey = defineSecret("ADMIN_MFA_ENCRYPTION_KEY");
const cloudinaryApiKey = defineSecret("CLOUDINARY_API_KEY");
const cloudinaryApiSecret = defineSecret("CLOUDINARY_API_SECRET");
const cloudinaryCloudName = defineSecret("CLOUDINARY_CLOUD_NAME");
const fedapayBaseUrl = defineString("FEDAPAY_BASE_URL", {
  default: "https://sandbox-api.fedapay.com/v1",
});

const FREE_SERVICES = 10;
const RECHARGE_AMOUNT = 1000;
const ADMIN_MFA_ISSUER = "Mon Artisan";
const REMINDER_INTERVALS_HOURS = [24, 72];
const RETENTION_WARNING_DAYS = 165;
const RETENTION_REVIEW_DAYS = 180;
const DAY_MS = 24 * 60 * 60 * 1000;
const PUBLIC_ARTISAN_SCAN_LIMIT = 300;
const PUBLIC_ARTISAN_RESULT_LIMIT = 12;

const publicSearchSynonyms = [
  [
    "maintenancier", "maintenance informatique", "technicien informatique",
    "reparateur ordinateur", "reparation ordinateur", "depannage ordinateur",
    "ordinateur", "pc", "laptop", "informatique",
  ],
  [
    "telephone", "reparateur telephone", "reparation telephone",
    "technicien portable", "smartphone", "mobile", "portable", "cellulaire",
  ],
  [
    "coiffure", "coiffeur", "coiffeuse", "salon de coiffure",
    "barbier", "barbiere", "tresseuse", "natteuse",
  ],
];

function normalizePublicSearch(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .map((word) => word.length > 3 && word.endsWith("s")
      ? word.slice(0, -1)
      : word)
    .join(" ");
}

function publicArtisanSearchScore(data, query) {
  if (!query) return 1;
  const trade = normalizePublicSearch(data.metier);
  const category = normalizePublicSearch(data.metierCategorie || data.categorie);
  const details = normalizePublicSearch([
    data.description,
    data.services,
    data.servicesProposes,
    data.prestations,
    data.specialites,
  ].filter((value) => typeof value === "string").join(" "));
  const expandedTerms = new Set([query]);
  const queryWords = query.split(" ").filter((word) => word.length >= 4);

  for (const group of publicSearchSynonyms) {
    const normalizedGroup = group.map(normalizePublicSearch);
    const activatesGroup = normalizedGroup.some((term) =>
      term.includes(query) ||
      query.includes(term) ||
      term.split(" ").some((word) => queryWords.includes(word)),
    );
    if (activatesGroup) {
      normalizedGroup.forEach((term) => expandedTerms.add(term));
    }
  }

  const containsPhrase = (text, phrase) =>
    text.length > 0 && phrase.length > 0 &&
      ` ${text} `.includes(` ${phrase} `);
  if (containsPhrase(trade, query)) return 120;
  if ([...expandedTerms].some((term) => containsPhrase(trade, term))) return 105;
  if (containsPhrase(category, query)) return 90;
  if (containsPhrase(details, query)) return 60;
  if ([...expandedTerms].some((term) => containsPhrase(details, term))) return 50;
  return 0;
}

function publicText(value, maxLength = 100) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function publicPhotoUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return "";
  try {
    return new URL(value).protocol === "https:" ? value : "";
  } catch {
    return "";
  }
}

function toDate(value) {
  return value && typeof value.toDate === "function" ? value.toDate() : null;
}

function hasSentReminderSince(lastActiveAt, sentAt) {
  const sentDate = toDate(sentAt);
  return sentDate !== null && sentDate >= lastActiveAt;
}

async function sendArtisanLocationReminder(userDoc, now) {
  const user = userDoc.data();
  const lastActiveAt = toDate(user.lastActiveAt);
  const token = user.fcmToken;
  if (!lastActiveAt || typeof token !== "string" || token.length === 0) return;
  if (user.nonEssentialNotificationsEnabled === false) return;
  if (user.isActive === false || user.isBanned === true) return;
  if (hasSentReminderSince(lastActiveAt, user.artisanLocationReminderSentAt)) {
    return;
  }

  let dueAt = toDate(user.artisanLocationReminderDueAt);
  if (!dueAt || dueAt < lastActiveAt) {
    const intervalHours =
      REMINDER_INTERVALS_HOURS[crypto.randomInt(REMINDER_INTERVALS_HOURS.length)];
    dueAt = new Date(lastActiveAt.getTime() + intervalHours * 60 * 60 * 1000);
    await userDoc.ref.update({
      artisanLocationReminderDueAt: Timestamp.fromDate(dueAt),
    });
  }
  if (dueAt > now) return;

  const claimed = await db.runTransaction(async (transaction) => {
    const currentSnapshot = await transaction.get(userDoc.ref);
    if (!currentSnapshot.exists) return false;

    const current = currentSnapshot.data();
    const currentLastActiveAt = toDate(current.lastActiveAt);
    const currentDueAt = toDate(current.artisanLocationReminderDueAt);
    const claimedAt = toDate(current.artisanLocationReminderClaimedAt);
    if (!currentLastActiveAt ||
        currentLastActiveAt.getTime() !== lastActiveAt.getTime() ||
        !currentDueAt ||
        currentDueAt > now ||
        current.fcmToken !== token ||
        current.isActive === false ||
        current.isBanned === true ||
        hasSentReminderSince(currentLastActiveAt, current.artisanLocationReminderSentAt) ||
        (claimedAt && now.getTime() - claimedAt.getTime() < 30 * 60 * 1000)) {
      return false;
    }

    transaction.update(userDoc.ref, {
      artisanLocationReminderClaimedAt: Timestamp.fromDate(now),
    });
    return true;
  });
  if (!claimed) return;

  const notificationRef = db.collection("notifications")
    .doc(`artisan_location_${userDoc.id}_${lastActiveAt.getTime()}`);
  const title = "Actualisez votre position";
  const message =
    "Une position à jour aide les clients proches à vous trouver. Ouvrez Mon Artisan pour l’actualiser.";

  try {
    const existingNotification = await notificationRef.get();
    if (!existingNotification.exists) {
      await notificationRef.create({
        userId: userDoc.id,
        titre: title,
        message,
        type: "artisan_location_reminder",
        data: { screen: "home_artisan", action: "update_location" },
        isRead: false,
        pushSent: true,
        createdAt: Timestamp.fromDate(now),
      });
    }

    await getMessaging().send({
      token,
      notification: { title, body: message },
      data: { type: "artisan_location_reminder", action: "update_location" },
      android: { priority: "high" },
      apns: { payload: { aps: { sound: "default" } } },
    });

    await userDoc.ref.update({
      artisanLocationReminderSentAt: Timestamp.fromDate(now),
      artisanLocationReminderDueAt: null,
      artisanLocationReminderClaimedAt: null,
    });
  } catch (error) {
    await userDoc.ref.update({
      artisanLocationReminderClaimedAt: null,
    });
    if (error.code === "messaging/registration-token-not-registered" ||
        error.code === "messaging/invalid-registration-token") {
      await userDoc.ref.update({ fcmToken: FieldValue.delete() });
    }
    console.error(`Unable to remind artisan ${userDoc.id}`, error);
  }
}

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
        quotaRechargeStartedAt: FieldValue.serverTimestamp(),
      });
    });

    try {
      const user = await getAuth().getUser(uid);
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
          createdAt: FieldValue.serverTimestamp(),
        });
        transaction.update(artisanRef, {
          quotaRechargePendingRequestId: null,
          quotaRechargeStartedAt: null,
          quotaRechargeTransactionId: transactionId,
          updatedAt: FieldValue.serverTimestamp(),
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
              updatedAt: FieldValue.serverTimestamp(),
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
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.update(rechargeRef, {
        status: "completed",
        completedAt: FieldValue.serverTimestamp(),
      });
    });

    return { status: "completed", prestationsRestantes: remaining };
  },
);

exports.remindInactiveArtisans = onSchedule(
  {
    schedule: "every 6 hours",
    timeZone: "Africa/Porto-Novo",
    maxInstances: 1,
  },
  async () => {
    const pageSize = 500;
    const now = new Date();
    const processedIds = new Set();
    const processQuery = async (filter) => {
      let query = db.collection("users").where(...filter).limit(pageSize);
      while (true) {
        const snapshot = await query.get();
        if (snapshot.empty) break;

        for (const userDoc of snapshot.docs) {
          if (processedIds.has(userDoc.id)) continue;
          processedIds.add(userDoc.id);
          try {
            await sendArtisanLocationReminder(userDoc, now);
          } catch (error) {
            console.error(`Unable to process artisan reminder ${userDoc.id}`, error);
          }
        }

        if (snapshot.size < pageSize) break;
        query = query.startAfter(snapshot.docs[snapshot.docs.length - 1]);
      }
    };

    await processQuery(["roles", "array-contains", "artisan"]);
    await processQuery(["role", "==", "artisan"]);
  },
);

exports.reviewInactiveAccounts = onSchedule(
  {
    schedule: "every day 00:15",
    timeZone: "Africa/Porto-Novo",
    maxInstances: 1,
  },
  async () => {
    const now = new Date();
    const warningCutoff = new Date(now.getTime() - RETENTION_WARNING_DAYS * DAY_MS);
    const reviewCutoff = new Date(now.getTime() - RETENTION_REVIEW_DAYS * DAY_MS);
    const adminsSnapshot = await db.collection("users")
      .where("roles", "array-contains", "admin")
      .get();
    const legacyAdminsSnapshot = await db.collection("users")
      .where("role", "==", "admin")
      .get();
    const adminRefs = [...adminsSnapshot.docs, ...legacyAdminsSnapshot.docs]
      .map((doc) => doc.ref);
    const uniqueAdminRefs = [...new Map(adminRefs.map((ref) => [ref.id, ref])).values()];
    let cursor = null;
    let scanned = 0;
    let warnings = 0;
    let reviews = 0;

    while (true) {
      let query = db.collection("users").orderBy("__name__").limit(400);
      if (cursor) query = query.startAfter(cursor);
      const snapshot = await query.get();
      if (snapshot.empty) break;

      for (const userDoc of snapshot.docs) {
        const user = userDoc.data();
        if (user.isActive === false || user.isBanned === true) continue;

        const lastActivity = toDate(user.lastActiveAt) || toDate(user.createdAt);
        if (!lastActivity) continue;
        scanned += 1;

        if (lastActivity <= reviewCutoff) {
          if (user.retentionStatus === "pending_admin_review") continue;
          if (uniqueAdminRefs.length === 0) {
            console.error("Cannot queue inactive account review: no administrator accounts are configured.");
            continue;
          }
          const reviewAt = Timestamp.fromDate(now);
          await userDoc.ref.update({
            retentionStatus: "pending_admin_review",
            retentionReviewAt: reviewAt,
          });
          const batch = db.batch();
          for (const adminRef of uniqueAdminRefs) {
            const adminNotification = db.collection("notifications").doc();
            batch.set(adminNotification, {
              userId: adminRef.id,
              titre: "Compte inactif à examiner",
              message: `Le compte ${user.email || userDoc.id} a dépassé 180 jours d’inactivité. Aucune donnée n’a été supprimée.`,
              type: "inactive_account_review",
              data: { userId: userDoc.id },
              isRead: false,
              createdAt: reviewAt,
            });
          }
          await batch.commit();
          reviews += 1;
          continue;
        }

        if (lastActivity <= warningCutoff) {
          if (user.nonEssentialNotificationsEnabled === false) continue;
          const warningSentAt = toDate(user.retentionWarningAt);
          if (warningSentAt && warningSentAt >= lastActivity) continue;

          const warningAt = Timestamp.fromDate(now);
          const userNotificationRef = db.collection("notifications").doc();
          const message =
            "Votre compte est inactif depuis plus de 165 jours. Il sera signalé à l’équipe Mon Artisan à 180 jours. Connectez-vous pour maintenir votre compte actif.";
          const batch = db.batch();
          batch.set(userNotificationRef, {
            userId: userDoc.id,
            titre: "Votre compte est inactif",
            message,
            type: "inactive_account_warning",
            isRead: false,
            createdAt: warningAt,
          });
          batch.update(userDoc.ref, { retentionWarningAt: warningAt });
          await batch.commit();

          if (typeof user.fcmToken === "string" && user.fcmToken.length > 0) {
            try {
              await getMessaging().send({
                token: user.fcmToken,
                notification: {
                  title: "Votre compte Mon Artisan est inactif",
                  body: message,
                },
                data: { type: "inactive_account_warning" },
              });
            } catch (error) {
              console.error(`Unable to send inactivity warning ${userDoc.id}`, error);
            }
          }
          warnings += 1;
        }
      }

      cursor = snapshot.docs[snapshot.docs.length - 1];
      if (snapshot.size < 400) break;
    }

    console.log(`Inactive account review: ${scanned} checked, ${warnings} warned, ${reviews} queued for admin review.`);
  },
);

function isAdminSnapshot(snapshot) {
  const data = snapshot.data() || {};
  const roles = Array.isArray(data.roles) ? data.roles : [data.role];
  return data.isAdmin === true || roles.includes("admin");
}

function isAdminMfaVerified(userData, request) {
  const verifiedAt = toDate(userData.adminMfaVerifiedAt);
  return userData.adminMfaVerifiedAuthTime === request.auth.token.auth_time &&
    verifiedAt !== null &&
    Date.now() - verifiedAt.getTime() < 12 * 60 * 60 * 1000;
}

async function requireAdmin(request) {
  const uid = requireUid(request);
  const userSnapshot = await db.collection("users").doc(uid).get();
  if (!userSnapshot.exists || !isAdminSnapshot(userSnapshot)) {
    throw new HttpsError("permission-denied", "Réservé aux administrateurs.");
  }
  return { uid, userSnapshot };
}

async function recordMfaFailure(mfaRef, countField, lockField) {
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(mfaRef);
    const data = snapshot.data() || {};
    const lockedUntil = toDate(data[lockField]);
    if (lockedUntil && lockedUntil.getTime() > Date.now()) {
      throw new HttpsError("resource-exhausted", "Trop de tentatives. Réessayez plus tard.");
    }
    const attempts = (data[countField] || 0) + 1;
    transaction.update(mfaRef, {
      [countField]: attempts >= 5 ? 0 : attempts,
      [lockField]: attempts >= 5
        ? Timestamp.fromMillis(Date.now() + 5 * 60 * 1000)
        : null,
    });
  });
}

function getMfaEncryptionKey() {
  const key = Buffer.from(adminMfaEncryptionKey.value(), "base64");
  if (key.length !== 32) {
    throw new HttpsError(
      "failed-precondition",
      "La clé de chiffrement MFA doit contenir 32 octets encodés en base64.",
    );
  }
  return key;
}

function encryptMfaSecret(secret) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getMfaEncryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(secret, "utf8"),
    cipher.final(),
  ]);
  return {
    iv: iv.toString("base64"),
    ciphertext: ciphertext.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
  };
}

function decryptMfaSecret(encrypted) {
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getMfaEncryptionKey(),
    Buffer.from(encrypted.iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(encrypted.tag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(encrypted.ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8");
}

function encodeBase32(bytes) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  let encoded = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      encoded += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) encoded += alphabet[(value << (5 - bits)) & 31];
  return encoded;
}

function decodeBase32(value) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let buffer = 0;
  const bytes = [];
  for (const character of value.replace(/=+$/g, "").toUpperCase()) {
    const digit = alphabet.indexOf(character);
    if (digit < 0) throw new Error("Invalid base32 secret");
    buffer = (buffer << 5) | digit;
    bits += 5;
    if (bits >= 8) {
      bytes.push((buffer >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function verifyTotp(secret, code, now = Date.now(), lastUsedCounter = -1) {
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return null;
  const key = decodeBase32(secret);
  const currentCounter = Math.floor(now / 30_000);
  for (const counter of [currentCounter - 1, currentCounter, currentCounter + 1]) {
    if (counter <= lastUsedCounter || counter < 0) continue;
    const counterBytes = Buffer.alloc(8);
    counterBytes.writeBigUInt64BE(BigInt(counter));
    const digest = crypto.createHmac("sha1", key).update(counterBytes).digest();
    const offset = digest[digest.length - 1] & 15;
    const binary = digest.readUInt32BE(offset) & 0x7fffffff;
    const expected = String(binary % 1_000_000).padStart(6, "0");
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(code))) {
      return counter;
    }
  }
  return null;
}

function cloudinaryAssetFromUrl(value) {
  if (typeof value !== "string") return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.hostname !== "res.cloudinary.com") return null;
  const segments = url.pathname.split("/").filter(Boolean);
  const uploadIndex = segments.indexOf("upload");
  if (uploadIndex < 2) return null;
  const resourceType = segments[uploadIndex - 1];
  if (!["image", "video", "raw"].includes(resourceType)) return null;
  let publicIdParts = segments.slice(uploadIndex + 1);
  const versionIndex = publicIdParts.findIndex((part) => /^v\d+$/.test(part));
  if (versionIndex >= 0) {
    publicIdParts = publicIdParts.slice(versionIndex + 1);
  } else {
    while (publicIdParts.length > 1 &&
        /^[a-z]_[^/]+$/.test(publicIdParts[0])) {
      publicIdParts = publicIdParts.slice(1);
    }
  }
  if (publicIdParts.length === 0) return null;
  const last = publicIdParts[publicIdParts.length - 1];
  publicIdParts[publicIdParts.length - 1] = last.replace(/\.[^.]+$/, "");
  const publicId = publicIdParts.join("/");
  return publicId ? { resourceType, publicId } : null;
}

function collectCloudinaryAssets(value, assets) {
  if (typeof value === "string") {
    const asset = cloudinaryAssetFromUrl(value);
    if (asset) assets.set(`${asset.resourceType}:${asset.publicId}`, asset);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectCloudinaryAssets(item, assets);
    return;
  }
  if (value && typeof value === "object") {
    for (const item of Object.values(value)) collectCloudinaryAssets(item, assets);
  }
}

async function collectDocumentTreeAssets(ref, assets) {
  const snapshot = await ref.get();
  if (!snapshot.exists) return;
  collectCloudinaryAssets(snapshot.data(), assets);
  const subcollections = await ref.listCollections();
  for (const collection of subcollections) {
    const children = await collection.get();
    for (const child of children.docs) {
      collectCloudinaryAssets(child.data(), assets);
      await collectDocumentTreeAssets(child.ref, assets);
    }
  }
}

async function deleteCloudinaryAsset(asset) {
  const cloudName = cloudinaryCloudName.value();
  const apiKey = cloudinaryApiKey.value();
  const apiSecret = cloudinaryApiSecret.value();
  if (!cloudName || !apiKey || !apiSecret) {
    throw new HttpsError(
      "failed-precondition",
      "Les secrets Cloudinary ne sont pas configurés pour supprimer les médias.",
    );
  }

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = crypto
    .createHash("sha1")
    .update(`public_id=${asset.publicId}&timestamp=${timestamp}${apiSecret}`)
    .digest("hex");
  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${asset.resourceType}/destroy`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        public_id: asset.publicId,
        timestamp,
        api_key: apiKey,
        signature,
      }),
    },
  );
  if (!response.ok) {
    throw new Error(`Cloudinary delete failed with HTTP ${response.status}`);
  }
  const result = await response.json();
  if (result.result !== "ok" && result.result !== "not found") {
    throw new Error(`Cloudinary refused deletion (${result.result || "unknown"})`);
  }
}

async function writeAuditLog({ action, userId, actorId, changedFields = [] }) {
  const now = new Date();
  await db.collection("audit_logs").add({
    action,
    userId,
    actorId: actorId || null,
    changedFields,
    createdAt: Timestamp.fromDate(now),
    expiresAt: Timestamp.fromDate(new Date(now.getTime() + 60 * DAY_MS)),
  });
}

function serializeExportValue(value) {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(serializeExportValue);
  if (value && typeof value === "object") {
    if (typeof value.latitude === "number" &&
        typeof value.longitude === "number") {
      return { latitude: value.latitude, longitude: value.longitude };
    }
    if (typeof value.path === "string" && typeof value.get === "function") {
      return value.path;
    }
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        serializeExportValue(item),
      ]),
    );
  }
  return value;
}

async function getDocumentsByOwner(collectionName, field, uid) {
  const snapshot = await db.collection(collectionName).where(field, "==", uid).get();
  return snapshot.docs;
}

function exportDocuments(documents) {
  return documents.map((document) => ({
    id: document.id,
    ...serializeExportValue(document.data()),
  }));
}

exports.exportPersonalData = onCall(
  { timeoutSeconds: 300, memory: "1GiB" },
  async (request) => {
  const uid = requireUid(request);
  const userRef = db.collection("users").doc(uid);
  const userSnapshot = await userRef.get();
  if (!userSnapshot.exists) {
    throw new HttpsError("not-found", "Profil utilisateur introuvable.");
  }

  const [
    artisansByOwner,
    artisanById,
    clientOrders,
    artisanOrders,
    notifications,
    notificationsByDataOwner,
    clientReviews,
    artisanReviews,
    chats,
    agentProfiles,
    agentsByOwner,
    favorites,
    reportsByOwner,
    reportsByReporter,
    withdrawalsByOwner,
    withdrawalsByArtisan,
    withdrawalsByAgent,
    cancellationByOwner,
    cancellationByClient,
    cancellationByArtisan,
    quotaByArtisan,
    quotaByUser,
    auditByTarget,
    auditByActor,
  ] = await Promise.all([
    getDocumentsByOwner("artisans", "userId", uid),
    db.collection("artisans").doc(uid).get().then((doc) => doc.exists ? [doc] : []),
    getDocumentsByOwner("commandes", "clientId", uid),
    getDocumentsByOwner("commandes", "artisanId", uid),
    getDocumentsByOwner("notifications", "userId", uid),
    getDocumentsByOwner("notifications", "data.userId", uid),
    getDocumentsByOwner("avis", "clientId", uid),
    getDocumentsByOwner("avis", "artisanId", uid),
    db.collection("chats").where("participants", "array-contains", uid).get()
      .then((snapshot) => snapshot.docs),
    db.collection("agents").doc(uid).get().then((doc) => doc.exists ? [doc] : []),
    getDocumentsByOwner("agents", "userId", uid),
    getDocumentsByOwner("favoris", "clientId", uid),
    getDocumentsByOwner("signalements", "userId", uid),
    getDocumentsByOwner("signalements", "reporterId", uid),
    getDocumentsByOwner("retraits", "userId", uid),
    getDocumentsByOwner("retraits", "artisanId", uid),
    getDocumentsByOwner("retraits", "agentId", uid),
    getDocumentsByOwner("annulation_feedbacks", "userId", uid),
    getDocumentsByOwner("annulation_feedbacks", "clientId", uid),
    getDocumentsByOwner("annulation_feedbacks", "artisanId", uid),
    getDocumentsByOwner("quotaRecharges", "artisanId", uid),
    getDocumentsByOwner("quotaRecharges", "userId", uid),
    getDocumentsByOwner("audit_logs", "userId", uid),
    getDocumentsByOwner("audit_logs", "actorId", uid),
  ]);
  const conversations = await Promise.all(chats.map(async (chat) => {
    const messages = await chat.ref.collection("messages").get();
    return {
      id: chat.id,
      ...serializeExportValue(chat.data()),
      messages: exportDocuments(messages.docs),
    };
  }));
  const dedupeDocuments = (documents) =>
    [...new Map(documents.map((document) => [document.id, document])).values()];
  const profile = serializeExportValue(userSnapshot.data());
  const payload = {
    exportedAt: new Date().toISOString(),
    profile: { id: userSnapshot.id, ...profile },
    artisanProfiles: exportDocuments(dedupeDocuments([
      ...artisansByOwner,
      ...artisanById,
    ])),
    agentProfiles: exportDocuments(dedupeDocuments([
      ...agentProfiles,
      ...agentsByOwner,
    ])),
    ordersAndQuotes: exportDocuments(dedupeDocuments([
      ...clientOrders,
      ...artisanOrders,
    ])),
    notifications: exportDocuments(dedupeDocuments([
      ...notifications,
      ...notificationsByDataOwner,
    ])),
    reviews: exportDocuments(dedupeDocuments([
      ...clientReviews,
      ...artisanReviews,
    ])),
    conversations,
    favorites: exportDocuments(favorites),
    reports: exportDocuments(dedupeDocuments([
      ...reportsByOwner,
      ...reportsByReporter,
    ])),
    withdrawals: exportDocuments(dedupeDocuments([
      ...withdrawalsByOwner,
      ...withdrawalsByArtisan,
      ...withdrawalsByAgent,
    ])),
    cancellationFeedback: exportDocuments(dedupeDocuments([
      ...cancellationByOwner,
      ...cancellationByClient,
      ...cancellationByArtisan,
    ])),
    quotaRecharges: exportDocuments(dedupeDocuments([
      ...quotaByArtisan,
      ...quotaByUser,
    ])),
    auditTrail: exportDocuments(dedupeDocuments([
      ...auditByTarget,
      ...auditByActor,
    ])),
  };
  await writeAuditLog({
    action: "personal_data_exported",
    userId: uid,
    actorId: uid,
  });
  return serializeExportValue(payload);
  },
);

exports.auditUserCreation = onDocumentCreated("users/{userId}", async (event) => {
  const snapshot = event.data;
  if (!snapshot) return;
  await writeAuditLog({
    action: "account_created",
    userId: event.params.userId,
    actorId: null,
  });
});

exports.auditUserDeletion = onDocumentDeleted("users/{userId}", async () => {
  await writeAuditLog({
    action: "account_deleted_anonymously",
    userId: null,
    actorId: null,
  });
});

exports.auditSensitiveUserUpdates = onDocumentUpdated(
  "users/{userId}",
  async (event) => {
    const before = event.data.before.data();
    const after = event.data.after.data();
    const watchedFields = [
      "nom",
      "prenom",
      "telephone",
      "email",
      "ville",
      "quartier",
      "position",
      "photoUrl",
      "roles",
      "retentionStatus",
    ];
    const changedFields = watchedFields.filter(
      (field) => JSON.stringify(before[field] ?? null) !==
        JSON.stringify(after[field] ?? null),
    );
    if (changedFields.length === 0) return;
    await writeAuditLog({
      action: changedFields.includes("retentionStatus")
        ? "retention_status_changed"
        : "profile_updated",
      userId: event.params.userId,
      actorId: null,
      changedFields,
    });
  },
);

exports.updateAdminPassword = onCall(async (request) => {
  const { uid, userSnapshot } = await requireAdmin(request);
  const authTime = Number(request.auth.token.auth_time);
  if (!Number.isFinite(authTime) || Date.now() / 1000 - authTime > 5 * 60) {
    throw new HttpsError(
      "failed-precondition",
      "Reconnectez-vous avant de renouveler le mot de passe administrateur.",
    );
  }
  if (!isAdminMfaVerified(userSnapshot.data(), request)) {
    throw new HttpsError(
      "permission-denied",
      "Validez d’abord votre second facteur administrateur.",
    );
  }

  const password = request.data?.newPassword;
  if (typeof password !== "string" ||
      password.length < 8 ||
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[^A-Za-z0-9]/.test(password)) {
    throw new HttpsError(
      "invalid-argument",
      "Le mot de passe doit contenir 8 caractères, une majuscule, une minuscule, un chiffre et un caractère spécial.",
    );
  }

  await getAuth().updateUser(uid, { password });
  await db.collection("users").doc(uid).update({
    passwordUpdatedAt: Timestamp.now(),
  });
  await writeAuditLog({
    action: "admin_password_updated",
    userId: uid,
    actorId: uid,
  });
  return { updated: true };
});

exports.searchPublicArtisans = onCall(
  { maxInstances: 5, memory: "256MiB", timeoutSeconds: 30 },
  async (request) => {
    const rawQuery = request.data?.query;
    const rawCity = request.data?.city;
    if ((rawQuery != null && typeof rawQuery !== "string") ||
        (rawCity != null && typeof rawCity !== "string")) {
      throw new HttpsError("invalid-argument", "La recherche est invalide.");
    }
    if ((rawQuery && rawQuery.length > 80) ||
        (rawCity && rawCity.length > 80)) {
      throw new HttpsError(
        "invalid-argument",
        "Le métier et la ville doivent faire 80 caractères ou moins.",
      );
    }

    const query = normalizePublicSearch(publicText(rawQuery, 80));
    const city = normalizePublicSearch(publicText(rawCity, 80));
    if (!query && !city) {
      throw new HttpsError(
        "invalid-argument",
        "Saisissez un métier ou une ville pour lancer la recherche.",
      );
    }

    const snapshot = await db.collection("artisans")
      .where("disponibilite", "==", true)
      .limit(PUBLIC_ARTISAN_SCAN_LIMIT)
      .get();
    const candidates = snapshot.docs
      .map((document) => {
        const data = document.data();
        const availableQuota = Number(data.prestationsRestantes ?? 10);
        if (data.commandeEnCours != null ||
            !Number.isFinite(availableQuota) ||
            availableQuota <= 0) {
          return null;
        }

        const location = normalizePublicSearch(
          `${data.ville || ""} ${data.quartier || ""}`,
        );
        if (city && !location.includes(city)) return null;

        const score = publicArtisanSearchScore(data, query);
        if (score === 0) return null;
        return { document, data, score };
      })
      .filter(Boolean)
      .sort((left, right) =>
        right.score - left.score ||
        Number(right.data.noteGlobale || 0) - Number(left.data.noteGlobale || 0) ||
        Number(right.data.nombreAvis || 0) - Number(left.data.nombreAvis || 0),
      )
      .slice(0, 60);

    if (candidates.length === 0) return { artisans: [] };

    const userIds = [...new Set(candidates
      .map(({ data }) => data.userId)
      .filter((userId) => typeof userId === "string" && userId.length > 0))];
    const userRefs = userIds
      .map((userId) => db.collection("users").doc(userId));
    const userSnapshots = userRefs.length > 0 ? await db.getAll(...userRefs) : [];
    const eligibleUserIds = new Set(
      userSnapshots
        .filter((userSnapshot) => {
          if (!userSnapshot.exists) return false;
          const user = userSnapshot.data();
          const roles = Array.isArray(user.roles) ? user.roles : [user.role];
          return roles.includes("artisan") &&
            user.isBanned !== true &&
            user.isActive !== false &&
            !user.retentionStatus;
        })
        .map((userSnapshot) => userSnapshot.id),
    );

    const artisans = candidates
      .filter(({ data }) => eligibleUserIds.has(data.userId))
      .slice(0, PUBLIC_ARTISAN_RESULT_LIMIT)
      .map(({ data }) => ({
        name: [publicText(data.prenom, 50), publicText(data.nom, 50)]
          .filter(Boolean)
          .join(" ") || "Artisan",
        metier: publicText(data.metier, 80) || "Artisan",
        category: publicText(data.metierCategorie || data.categorie, 80),
        city: publicText(data.ville, 80),
        quartier: publicText(data.quartier, 80),
        photoUrl: publicPhotoUrl(data.photoUrl),
        experience: Math.min(60, Math.max(0, Number(data.experience) || 0)),
        rating: Math.min(5, Math.max(0, Number(data.noteGlobale) || 0)),
        reviewCount: Math.max(0, Math.floor(Number(data.nombreAvis) || 0)),
        verified: data.isVerified === true,
      }));

    return { artisans };
  },
);

exports.getAdminMfaStatus = onCall(async (request) => {
  const { uid, userSnapshot } = await requireAdmin(request);
  const mfaSnapshot = await db.collection("admin_mfa").doc(uid).get();
  const mfa = mfaSnapshot.data() || {};
  return {
    enrolled: mfa.enabled === true,
    verified: mfa.enabled === true &&
      isAdminMfaVerified(userSnapshot.data(), request),
  };
});

exports.beginAdminMfaEnrollment = onCall(
  { secrets: [adminMfaEncryptionKey] },
  async (request) => {
    const { uid, userSnapshot } = await requireAdmin(request);
    const email = userSnapshot.data().email || request.auth.token.email;
    if (typeof email !== "string" || email.length === 0) {
      throw new HttpsError("failed-precondition", "L’administrateur doit avoir un e-mail.");
    }

    const mfaRef = db.collection("admin_mfa").doc(uid);
    const existing = await mfaRef.get();
    if (existing.data()?.enabled === true) {
      throw new HttpsError("already-exists", "La double authentification est déjà activée.");
    }

    const secret = encodeBase32(crypto.randomBytes(20));
    const encryptedSecret = encryptMfaSecret(secret);
    const expiresAt = Timestamp.fromMillis(Date.now() + 15 * 60 * 1000);
    await mfaRef.set({
      enabled: false,
      pendingSecret: encryptedSecret,
      pendingExpiresAt: expiresAt,
      pendingFailedAttempts: 0,
      pendingLockedUntil: null,
      updatedAt: Timestamp.now(),
    });

    const label = `${ADMIN_MFA_ISSUER}:${email}`;
    const provisioningUri = `otpauth://totp/${encodeURIComponent(label)}` +
      `?secret=${secret}&issuer=${encodeURIComponent(ADMIN_MFA_ISSUER)}` +
      "&algorithm=SHA1&digits=6&period=30";
    return { secret, provisioningUri, expiresAt: expiresAt.toMillis() };
  },
);

exports.verifyAdminMfaEnrollment = onCall(
  { secrets: [adminMfaEncryptionKey] },
  async (request) => {
    const { uid } = await requireAdmin(request);
    const code = request.data?.code;
    const mfaRef = db.collection("admin_mfa").doc(uid);
    const mfaSnapshot = await mfaRef.get();
    const mfa = mfaSnapshot.data() || {};
    const expiry = toDate(mfa.pendingExpiresAt);
    if (!mfaSnapshot.exists || !mfa.pendingSecret || !expiry || expiry <= new Date()) {
      throw new HttpsError("failed-precondition", "La configuration MFA a expiré. Recommencez.");
    }
    const pendingLockedUntil = toDate(mfa.pendingLockedUntil);
    if (pendingLockedUntil && pendingLockedUntil.getTime() > Date.now()) {
      throw new HttpsError("resource-exhausted", "Trop de tentatives. Réessayez dans quelques minutes.");
    }

    let secret;
    try {
      secret = decryptMfaSecret(mfa.pendingSecret);
    } catch (error) {
      console.error("Unable to decrypt pending admin MFA secret", error);
      throw new HttpsError("internal", "Configuration MFA indisponible.");
    }
    const counter = verifyTotp(secret, code);
    if (counter === null) {
      await recordMfaFailure(
        mfaRef,
        "pendingFailedAttempts",
        "pendingLockedUntil",
      );
      throw new HttpsError("invalid-argument", "Code invalide ou expiré.");
    }

    await db.runTransaction(async (transaction) => {
      const currentMfa = await transaction.get(mfaRef);
      const currentData = currentMfa.data() || {};
      if (currentData.enabled === true ||
          currentData.pendingSecret?.ciphertext !== mfa.pendingSecret.ciphertext) {
        throw new HttpsError("already-exists", "La double authentification est déjà activée.");
      }
      const userRef = db.collection("users").doc(uid);
      transaction.set(mfaRef, {
        enabled: true,
        encryptedSecret: mfa.pendingSecret,
        lastUsedCounter: counter,
        failedAttempts: 0,
        lockedUntil: null,
        enrolledAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
      transaction.update(userRef, {
        adminMfaVerifiedAuthTime: request.auth.token.auth_time,
        adminMfaVerifiedAt: Timestamp.now(),
      });
    });
    await writeAuditLog({
      action: "admin_mfa_enrolled",
      userId: uid,
      actorId: uid,
    });
    return { verified: true };
  },
);

exports.verifyAdminMfa = onCall(
  { secrets: [adminMfaEncryptionKey] },
  async (request) => {
    const { uid } = await requireAdmin(request);
    const mfaRef = db.collection("admin_mfa").doc(uid);
    const mfaSnapshot = await mfaRef.get();
    const mfa = mfaSnapshot.data() || {};
    if (!mfaSnapshot.exists || mfa.enabled !== true || !mfa.encryptedSecret) {
      throw new HttpsError("failed-precondition", "La double authentification n’est pas configurée.");
    }
    const lockedUntil = toDate(mfa.lockedUntil);
    if (lockedUntil && lockedUntil.getTime() > Date.now()) {
      throw new HttpsError("resource-exhausted", "Trop de tentatives. Réessayez dans quelques minutes.");
    }

    let secret;
    try {
      secret = decryptMfaSecret(mfa.encryptedSecret);
    } catch (error) {
      console.error("Unable to decrypt admin MFA secret", error);
      throw new HttpsError("internal", "Configuration MFA indisponible.");
    }
    const counter = verifyTotp(secret, request.data?.code, Date.now(), mfa.lastUsedCounter ?? -1);
    if (counter === null) {
      await recordMfaFailure(mfaRef, "failedAttempts", "lockedUntil");
      throw new HttpsError("invalid-argument", "Code invalide, déjà utilisé ou expiré.");
    }

    await db.runTransaction(async (transaction) => {
      const currentMfa = await transaction.get(mfaRef);
      const currentData = currentMfa.data() || {};
      if (currentData.lastUsedCounter !== mfa.lastUsedCounter) {
        throw new HttpsError("aborted", "Un autre code vient d’être validé. Réessayez.");
      }
      transaction.update(mfaRef, {
        lastUsedCounter: counter,
        failedAttempts: 0,
        lockedUntil: null,
        lastVerifiedAt: Timestamp.now(),
      });
      transaction.update(db.collection("users").doc(uid), {
        adminMfaVerifiedAuthTime: request.auth.token.auth_time,
        adminMfaVerifiedAt: Timestamp.now(),
      });
    });
    await writeAuditLog({
      action: "admin_mfa_verified",
      userId: uid,
      actorId: uid,
    });
    return { verified: true };
  },
);

exports.deletePersonalAccount = onCall(
  {
    timeoutSeconds: 540,
    memory: "1GiB",
    secrets: [cloudinaryApiKey, cloudinaryApiSecret, cloudinaryCloudName],
  },
  async (request) => {
    const uid = requireUid(request);
    const authTime = Number(request.auth.token.auth_time);
    if (!Number.isFinite(authTime) || Date.now() / 1000 - authTime > 5 * 60) {
      throw new HttpsError(
        "failed-precondition",
        "Reconnectez-vous avec votre mot de passe avant de confirmer l’effacement.",
      );
    }

    const userRef = db.collection("users").doc(uid);
    const userSnapshot = await userRef.get();
    if (userSnapshot.exists &&
        isAdminSnapshot(userSnapshot) &&
        !isAdminMfaVerified(userSnapshot.data(), request)) {
      throw new HttpsError(
        "permission-denied",
        "Validez d’abord votre second facteur administrateur.",
      );
    }

    const querySpecs = [
      ["artisans", "userId", "=="],
      ["agents", "userId", "=="],
      ["commandes", "clientId", "=="],
      ["commandes", "artisanId", "=="],
      ["chats", "participants", "array-contains"],
      ["notifications", "userId", "=="],
      ["notifications", "data.userId", "=="],
      ["avis", "clientId", "=="],
      ["avis", "artisanId", "=="],
      ["quotaRecharges", "userId", "=="],
      ["quotaRecharges", "artisanId", "=="],
      ["signalements", "userId", "=="],
      ["signalements", "reporterId", "=="],
      ["retraits", "userId", "=="],
      ["retraits", "agentId", "=="],
      ["retraits", "artisanId", "=="],
      ["annulation_feedbacks", "userId", "=="],
      ["annulation_feedbacks", "clientId", "=="],
      ["annulation_feedbacks", "artisanId", "=="],
      ["favoris", "userId", "=="],
      ["favoris", "clientId", "=="],
      ["audit_logs", "userId", "=="],
      ["audit_logs", "actorId", "=="],
    ];
    const matchingSnapshots = await Promise.all(
      querySpecs.map(([collection, field, operator]) =>
        db.collection(collection).where(field, operator, uid).get(),
      ),
    );

    const documentRefs = new Map();
    if (userSnapshot.exists) documentRefs.set(userRef.path, userRef);
    for (const collection of ["artisans", "agents", "admin_mfa"]) {
      const ref = db.collection(collection).doc(uid);
      const snapshot = await ref.get();
      if (snapshot.exists) documentRefs.set(ref.path, ref);
    }
    const assets = new Map();
    for (const snapshot of matchingSnapshots) {
      for (const document of snapshot.docs) {
        documentRefs.set(document.ref.path, document.ref);
      }
    }
    await Promise.all(
      [...documentRefs.values()].map((ref) =>
        collectDocumentTreeAssets(ref, assets),
      ),
    );

    const assetList = [...assets.values()];
    for (let index = 0; index < assetList.length; index += 5) {
      await Promise.all(assetList.slice(index, index + 5).map(deleteCloudinaryAsset));
    }

    for (const ref of documentRefs.values()) {
      await db.recursiveDelete(ref);
    }
    await getAuth().deleteUser(uid);
    return { deleted: true };
  },
);

exports.getAgentDashboardStats = onCall(async (request) => {
  const uid = requireUid(request);
  const agentSnapshot = await db.collection("users").doc(uid).get();
  const agent = agentSnapshot.data() || {};
  const roles = Array.isArray(agent.roles) ? agent.roles : [agent.role];
  if (!agentSnapshot.exists ||
      agent.isAgent !== true ||
      agent.agentStatus !== "approved" ||
      !roles.includes("agent")) {
    throw new HttpsError("permission-denied", "Réservé aux agents approuvés.");
  }

  const prospectsSnapshot = await db.collection("users")
    .where("roles", "array-contains", "artisan")
    .where("agentParrainId", "==", uid)
    .where("paiementInscription", "==", true)
    .get();
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  let dailyCount = 0;
  let monthlyCount = 0;
  const prospects = prospectsSnapshot.docs.map((document) => {
    const data = document.data();
    const paidAt = toDate(data.datePaiementInscription);
    if (paidAt && paidAt >= todayStart) dailyCount += 1;
    if (paidAt && paidAt >= monthStart) monthlyCount += 1;
    return {
      prenom: data.prenom || "",
      nom: data.nom || "",
      metier: data.metier || "Artisan",
      paidAt,
    };
  });
  prospects.sort((left, right) =>
    (right.paidAt?.getTime() || 0) - (left.paidAt?.getTime() || 0),
  );

  return {
    totalProspects: prospects.length,
    dailyCount,
    monthlyCount,
    recentProspects: prospects.slice(0, 5).map(({ prenom, nom, metier }) => ({
      prenom,
      nom,
      metier,
    })),
  };
});

exports.deleteExpiredAuditLogs = onCall(async (request) => {
  const { uid, userSnapshot } = await requireAdmin(request);
  if (!isAdminMfaVerified(userSnapshot.data(), request)) {
    throw new HttpsError("permission-denied", "Réservé aux administrateurs.");
  }

  const now = Timestamp.now();
  let deletedCount = 0;
  while (true) {
    const expired = await db.collection("audit_logs")
      .where("expiresAt", "<=", now)
      .limit(400)
      .get();
    if (expired.empty) break;

    const batch = db.batch();
    for (const log of expired.docs) batch.delete(log.ref);
    await batch.commit();
    deletedCount += expired.size;
    if (expired.size < 400) break;
  }

  await writeAuditLog({
    action: "expired_audit_logs_deleted",
    userId: uid,
    actorId: uid,
    changedFields: [`deletedCount:${deletedCount}`],
  });
  return { deletedCount };
});