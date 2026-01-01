const mongoose = require('mongoose');

/**
 * Schema pour cacher les statuts KYC des utilisateurs
 */
const kycStatusSchema = new mongoose.Schema(
  {
    // Identifiants
    walletAddress: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    moonpayCustomerId: {
      type: String,
      index: true,
    },

    // Statut KYC
    status: {
      type: String,
      enum: ['not_started', 'pending', 'approved', 'failed'],
      default: 'not_started',
      index: true,
    },

    // Détails du statut MoonPay
    moonpayStatus: {
      type: String,
    },

    // Informations supplémentaires
    kycLevel: {
      type: String,
    },
    
    // Données brutes de MoonPay
    rawData: {
      type: mongoose.Schema.Types.Mixed,
    },

    // Timestamps
    lastCheckedAt: {
      type: Date,
      default: Date.now,
    },
    approvedAt: {
      type: Date,
    },
    failedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

// Index pour expiration du cache
kycStatusSchema.index({ lastCheckedAt: 1 });

// Méthodes d'instance
kycStatusSchema.methods.updateStatus = function (newStatus, moonpayData = null) {
  this.status = newStatus;
  this.lastCheckedAt = new Date();
  
  if (moonpayData) {
    this.moonpayStatus = moonpayData.kycStatus;
    this.rawData = moonpayData;
    
    if (moonpayData.id) {
      this.moonpayCustomerId = moonpayData.id;
    }
  }

  if (newStatus === 'approved') {
    this.approvedAt = new Date();
  } else if (newStatus === 'failed') {
    this.failedAt = new Date();
  }

  return this.save();
};

// Méthodes statiques
kycStatusSchema.statics.findByWallet = function (walletAddress) {
  return this.findOne({ walletAddress });
};

kycStatusSchema.statics.isCacheValid = function (doc, maxAgeMinutes = 60) {
  if (!doc || !doc.lastCheckedAt) return false;
  const now = new Date();
  const diffMs = now - doc.lastCheckedAt;
  const diffMinutes = diffMs / (1000 * 60);
  return diffMinutes < maxAgeMinutes;
};

module.exports = mongoose.model('KycStatus', kycStatusSchema);
