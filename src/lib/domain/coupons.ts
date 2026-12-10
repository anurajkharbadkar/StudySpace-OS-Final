export interface PromoCoupon {
  code: string;
  tenantId: string;
  discountType: "PERCENT" | "FLAT_PAISE";
  value: number; // percent (1..100) or paise
  maxUses?: number;
  usedCount: number;
  expiresAt?: string; // YYYY-MM-DD
  isActive: boolean;
}

export function evaluateCouponDiscountPaise(params: {
  coupon: PromoCoupon | undefined;
  feePaise: number;
  todayIso?: string;
}): { valid: boolean; discountPaise: number; finalFeePaise: number; error?: string } {
  const { coupon, feePaise } = params;
  const today = params.todayIso || new Date().toISOString().slice(0, 10);

  if (!coupon || !coupon.isActive) {
    return { valid: false, discountPaise: 0, finalFeePaise: feePaise, error: "Coupon not found or inactive." };
  }
  if (coupon.expiresAt && coupon.expiresAt < today) {
    return { valid: false, discountPaise: 0, finalFeePaise: feePaise, error: "Coupon has expired." };
  }
  if (typeof coupon.maxUses === "number" && coupon.usedCount >= coupon.maxUses) {
    return { valid: false, discountPaise: 0, finalFeePaise: feePaise, error: "Coupon usage limit reached." };
  }

  let discountPaise = 0;
  if (coupon.discountType === "PERCENT") {
    const pct = Math.max(0, Math.min(100, Math.round(coupon.value)));
    discountPaise = Math.round((feePaise * pct) / 100);
  } else {
    discountPaise = Math.max(0, Math.round(coupon.value));
  }

  discountPaise = Math.min(feePaise, discountPaise);
  return {
    valid: true,
    discountPaise,
    finalFeePaise: Math.max(0, feePaise - discountPaise),
  };
}
