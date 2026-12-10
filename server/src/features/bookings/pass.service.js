import { invalidateUserAuthCache } from '../../config/cache.js';
import { AppError } from '../../middlewares/errorHandler.js';
import { User } from '../auth/auth.model.js';
import { createInAppNotification } from '../notifications/notification.model.js';
import { WalletTransaction } from './walletTransaction.model.js';

export const BMS_PASS_PLANS = {
  SUPERSTAR_MONTHLY: {
    planCode: 'SUPERSTAR_MONTHLY',
    planName: 'Superstar Monthly Pass',
    price: 299,
    durationDays: 30,
    convenienceWaivers: 4,
    tagline: '₹0 Convenience Fee on up to 4 bookings for 30 days',
  },
  SUPERSTAR_QUARTERLY: {
    planCode: 'SUPERSTAR_QUARTERLY',
    planName: 'Superstar Quarterly Pass',
    price: 799,
    durationDays: 90,
    convenienceWaivers: 12,
    tagline: '₹0 Convenience Fee on up to 12 bookings for 90 days',
  },
};

export function formatBmsPassStatus(bmsPass, now = new Date()) {
  const expiresAt = bmsPass?.expiresAt ? new Date(bmsPass.expiresAt) : null;
  const isActive = Boolean(bmsPass?.isActive && expiresAt && expiresAt > now);
  const convenienceWaiversRemaining = isActive
    ? Math.max(0, Number(bmsPass?.convenienceWaiversRemaining) || 0)
    : 0;

  return {
    isActive,
    canWaiveConvenienceFee: isActive && convenienceWaiversRemaining > 0,
    planCode: isActive ? bmsPass.planCode || '' : '',
    planName: isActive ? bmsPass.planName || 'Superstar Pass' : '',
    startedAt: isActive ? bmsPass.startedAt || null : null,
    expiresAt: isActive ? expiresAt : null,
    convenienceWaiversRemaining,
    monthlyPerksUsed: Number(bmsPass?.monthlyPerksUsed) || 0,
  };
}

export async function getMyBmsPass(userId) {
  const user = await User.findById(userId).select('bmsPass walletBalance').lean();
  if (!user) {
    throw new AppError('User not found', 404);
  }
  return {
    bmsPass: formatBmsPassStatus(user.bmsPass),
    plans: Object.values(BMS_PASS_PLANS),
    walletBalance: Number(user.walletBalance) || 0,
  };
}

export async function purchaseBmsPass({ userId, planCode, payWithWallet = false }) {
  const plan = BMS_PASS_PLANS[String(planCode || '').trim().toUpperCase()];
  if (!plan) {
    throw new AppError('Select a valid BMS Superstar Pass plan', 400);
  }

  const now = new Date();
  let updatedWalletBalance = null;

  if (payWithWallet) {
    const debitedUser = await User.findOneAndUpdate(
      { _id: userId, walletBalance: { $gte: plan.price } },
      { $inc: { walletBalance: -plan.price } },
      { new: true }
    );
    if (!debitedUser) {
      throw new AppError(
        `Insufficient BMS Wallet balance for ₹${plan.price} ${plan.planName}`,
        409
      );
    }
    updatedWalletBalance = debitedUser.walletBalance;
    await WalletTransaction.create({
      userId,
      type: 'debit',
      source: 'booking_payment',
      amount: plan.price,
      balanceAfter: updatedWalletBalance,
      description: `Purchased ${plan.planName} (${plan.convenienceWaivers} fee waivers)`,
    });
  }

  const user = await User.findById(userId).select('bmsPass walletBalance');
  if (!user) {
    throw new AppError('User account not found', 404);
  }

  const existingActive = formatBmsPassStatus(user.bmsPass, now);
  const baseStart = existingActive.isActive ? new Date(existingActive.expiresAt) : now;
  const nextExpiresAt = new Date(baseStart.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);
  const nextWaivers =
    (existingActive.isActive ? existingActive.convenienceWaiversRemaining : 0) +
    plan.convenienceWaivers;

  user.bmsPass = {
    isActive: true,
    planCode: plan.planCode,
    planName: plan.planName,
    startedAt: existingActive.isActive ? user.bmsPass.startedAt : now,
    expiresAt: nextExpiresAt,
    convenienceWaiversRemaining: nextWaivers,
    monthlyPerksUsed: existingActive.isActive ? user.bmsPass.monthlyPerksUsed || 0 : 0,
  };
  await user.save();
  await invalidateUserAuthCache(userId);

  createInAppNotification({
    userId,
    type: 'booking',
    title: `${plan.planName} Activated!`,
    message: `Enjoy ₹0 convenience fees on ${nextWaivers} booking(s) until ${nextExpiresAt.toLocaleDateString('en-IN')}.`,
    link: '/bookings',
  });

  return {
    bmsPass: formatBmsPassStatus(user.bmsPass),
    walletBalance: updatedWalletBalance ?? Number(user.walletBalance) ?? 0,
  };
}
