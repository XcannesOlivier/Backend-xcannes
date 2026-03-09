const mongoose = require('mongoose');

/**
 * Schema pour logger tous les webhooks reçus de MoonPay
 */
const webhookLogSchema = new mongoose.Schema(
  {
    // Identifiants
    eventId: {
      type: String,
      index: true,
    },
    eventType: {
      type: String,
      required: true,
      index: true,
    },

    // Données du webhook
    payload: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },

    // Original payload (unsanitized) — used for retry/replay
    rawPayload: {
      type: mongoose.Schema.Types.Mixed,
    },

    // Signature et vérification
    signature: {
      type: String,
    },
    verified: {
      type: Boolean,
      default: false,
    },

    // Traitement
    processed: {
      type: Boolean,
      default: false,
      index: true,
    },
    processedAt: {
      type: Date,
    },
    processingError: {
      type: String,
    },

    // Metadata
    headers: {
      type: mongoose.Schema.Types.Mixed,
    },
    ipAddress: {
      type: String,
    },
  },
  {
    timestamps: true,
  }
);

// Index pour les requêtes fréquentes
webhookLogSchema.index({ eventType: 1, createdAt: -1 });
webhookLogSchema.index({ processed: 1, createdAt: -1 });

// Méthodes d'instance
webhookLogSchema.methods.markProcessed = function (error = null) {
  this.processed = true;
  this.processedAt = new Date();
  if (error) {
    this.processingError = error.message || String(error);
  }
  return this.save();
};

module.exports = mongoose.model('WebhookLog', webhookLogSchema);
