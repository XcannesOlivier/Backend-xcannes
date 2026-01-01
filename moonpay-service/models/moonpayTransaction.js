const mongoose = require('mongoose');

/**
 * Schema pour stocker les transactions MoonPay
 */
const moonpayTransactionSchema = new mongoose.Schema(
  {
    // Identifiants
    moonpayTransactionId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    walletAddress: {
      type: String,
      required: true,
      index: true,
    },
    externalCustomerId: {
      type: String,
      required: true,
    },

    // Type de transaction
    type: {
      type: String,
      enum: ['buy', 'sell'],
      required: true,
    },

    // Statut
    status: {
      type: String,
      enum: ['pending', 'waitingPayment', 'waitingAuthorization', 'completed', 'failed', 'cancelled'],
      default: 'pending',
      index: true,
    },

    // Montants fiat
    fiatCurrency: {
      type: String,
      required: true,
    },
    fiatAmount: {
      type: Number,
      required: true,
    },
    fiatFee: {
      type: Number,
      default: 0,
    },

    // Montants crypto
    cryptoCurrency: {
      type: String,
      required: true,
    },
    cryptoAmount: {
      type: Number,
    },

    // Informations KYC
    kycStatus: {
      type: String,
      enum: ['not_started', 'pending', 'approved', 'failed'],
    },

    // Informations paiement
    paymentMethod: {
      type: String,
    },

    // Adresses blockchain
    depositAddress: {
      type: String,
    },
    depositHash: {
      type: String,
    },

    // Métadonnées
    metadata: {
      type: mongoose.Schema.Types.Mixed,
    },

    // Données brutes de MoonPay
    rawData: {
      type: mongoose.Schema.Types.Mixed,
    },

    // Timestamps
    initiatedAt: {
      type: Date,
      default: Date.now,
    },
    completedAt: {
      type: Date,
    },
    failedAt: {
      type: Date,
    },
  },
  {
    timestamps: true, // createdAt, updatedAt automatiques
  }
);

// Index composites pour les requêtes fréquentes
moonpayTransactionSchema.index({ walletAddress: 1, createdAt: -1 });
moonpayTransactionSchema.index({ status: 1, createdAt: -1 });

// Méthodes d'instance
moonpayTransactionSchema.methods.markCompleted = function () {
  this.status = 'completed';
  this.completedAt = new Date();
  return this.save();
};

moonpayTransactionSchema.methods.markFailed = function (reason) {
  this.status = 'failed';
  this.failedAt = new Date();
  if (reason) {
    this.metadata = { ...this.metadata, failureReason: reason };
  }
  return this.save();
};

// Méthodes statiques
moonpayTransactionSchema.statics.findByWallet = function (walletAddress, limit = 50) {
  return this.find({ walletAddress })
    .sort({ createdAt: -1 })
    .limit(limit);
};

moonpayTransactionSchema.statics.findPendingTransactions = function () {
  return this.find({
    status: { $in: ['pending', 'waitingPayment', 'waitingAuthorization'] },
  }).sort({ createdAt: -1 });
};

module.exports = mongoose.model('MoonPayTransaction', moonpayTransactionSchema);
