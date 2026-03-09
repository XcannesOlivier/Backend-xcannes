/**
 * async.js — Shared async utility functions.
 */

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

module.exports = { sleep };
