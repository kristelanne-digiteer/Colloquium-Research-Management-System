import * as auth from '../../backend/controllers/authController.js';
import { runAiDetection } from '../../backend/controllers/aiDetectController.js';

// Scanning a manuscript can take a while.
export const config = { maxDuration: 60 };

const handlers = {
  register: auth.register,
  'verify-pin': auth.verifyPin,
  'resend-pin': auth.resendPin,
  'forgot-password': auth.forgotPassword,
  'reset-password': auth.resetPassword,
  'change-password': auth.changePassword,
  'notify-decision': auth.notifyDecision,
  'ai-detect': runAiDetection,
};

export default async function handler(req, res) {
  const { action } = req.query;
  const fn = handlers[action];

  if (req.method !== 'POST' || !fn) {
    return res.status(404).json({ error: 'Not found' });
  }

  return fn(req, res);
}