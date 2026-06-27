import { Router } from "express";
import { log } from "../lib/logger.js";

const router = Router();

// API Route: GDPR Delete My IP Data
router.post("/api/gdpr/delete-my-ip", async (req, res) => {
  const ipAddress = (Array.isArray(req.headers["x-forwarded-for"])
    ? req.headers["x-forwarded-for"][0]
    : req.headers["x-forwarded-for"] || req.socket.remoteAddress || "127.0.0.1").split(",")[0].trim();

  try {
    const { client } = await import("../db/index.js");
    const { storage } = await import("../lib/storage/index.js");

    const result = await client.execute({
      sql: "SELECT id, source_url, output_url FROM jobs WHERE ip_address = ?",
      args: [ipAddress]
    });

    for (const row of result.rows) {
      const sourceUrl = row.source_url as string;
      const outputUrl = row.output_url as string;
      if (sourceUrl) {
        try { await storage.delete(sourceUrl); } catch {}
      }
      if (outputUrl) {
        try { await storage.delete(outputUrl); } catch {}
      }
    }

    const deleteResult = await client.execute({
      sql: "DELETE FROM jobs WHERE ip_address = ?",
      args: [ipAddress]
    });

    log.info({ ip: ipAddress, count: deleteResult.rowsAffected }, "GDPR IP purge executed successfully.");

    return res.json({
      success: true,
      message: `${deleteResult.rowsAffected} jobs de conversion et fichiers associés nettoyés conformément au RGPD.`
    });
  } catch (err: any) {
    log.error({ ip: ipAddress, error: err.message }, "GDPR deletion request failed");
    return res.status(500).json({ error: "Erreur interne lors de la suppression RGPD de vos IP." });
  }
});

// API Route: Abuse Report Submission
router.post("/api/abuse/report", async (req, res) => {
  const { jobId, reason, comments } = req.body;
  if (!reason || reason.trim() === "") {
    return res.status(400).json({ error: "Le motif du signalement est obligatoire." });
  }

  const ipAddress = (Array.isArray(req.headers["x-forwarded-for"])
    ? req.headers["x-forwarded-for"][0]
    : req.headers["x-forwarded-for"] || req.socket.remoteAddress || "127.0.0.1").split(",")[0].trim();

  const cleanComments = (comments || "").substring(0, 1000);

  try {
    const { safeguardedString, safeJobIdSchema } = await import("../lib/validators/zod-safeguards.js");
    const parseComment = safeguardedString("Comments").safeParse(cleanComments);
    if (!parseComment.success) {
      return res.status(400).json({ error: "Le commentaire contient des caractères ou scripts non autorisés." });
    }

    if (jobId) {
      const parseJob = safeJobIdSchema.safeParse(jobId);
      if (!parseJob.success) {
        return res.status(400).json({ error: "L'identifiant du Job à signaler est invalide." });
      }
    }

    const { client } = await import("../db/index.js");
    await client.execute({
      sql: "INSERT INTO abuse_reports (job_id, reporter_ip, reason, comments, created_at, status) VALUES (?, ?, ?, ?, ?, ?)",
      args: [jobId || null, ipAddress, reason, cleanComments, new Date().toISOString(), "pending"]
    });

    log.info({ ip: ipAddress, jobId, reason }, "Abuse report successfully registered.");

    return res.json({
      success: true,
      message: "Signalement enregistré avec succès. Merci de contribuer à la sécurité du service."
    });
  } catch (err: any) {
    log.error({ ip: ipAddress, jobId, error: err.message }, "Abuse report submission failed");
    return res.status(500).json({ error: "Le signalement n'a pas pu être enregistré." });
  }
});

export default router;
