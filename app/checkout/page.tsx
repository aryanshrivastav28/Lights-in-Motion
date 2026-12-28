"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { useLocalization } from "@/context/LocalizationContext";
import { useAuth } from "@/context/AuthContext";
import { captureAndStoreBrowserGps } from "@/components/analytics/SessionTracker";

export default function CheckoutPage() {
  const { cart, cartCount, cartTotal, clearCart, closeCart } = useCart();
  const { formatPrice } = useLocalization();
  const { user } = useAuth();

  // Ensure cart drawer is never open on the checkout page
  useEffect(() => {
    closeCart();
  }, [closeCart]);

  // Contact State
  const [email, setEmail] = useState("");
  const [emailOffers, setEmailOffers] = useState(true);

  // Delivery State
  const [country, setCountry] = useState("India");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");

  useEffect(() => {
    if (!user) return;
    setEmail((prev) => prev || user.email || "");
    if (user.name) {
      const parts = user.name.trim().split(/\s+/);
      setFirstName((prev) => prev || parts[0] || "");
      if (parts.length > 1) {
        setLastName((prev) => prev || parts.slice(1).join(" "));
      }
    }
  }, [user]);
  const [address, setAddress] = useState("");
  const [apartment, setApartment] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("Haryana");
  const [pinCode, setPinCode] = useState("");
  const [phone, setPhone] = useState("");
  const [saveInfo, setSaveInfo] = useState(false);

  // Payment & Billing State
  const [paymentMethod, setPaymentMethod] = useState<"razorpay" | "emi" | "cod">("razorpay");

  useEffect(() => {
    try {
      const pref = sessionStorage.getItem("lim_preferred_payment");
      if (pref === "emi") {
        setPaymentMethod("emi");
        sessionStorage.removeItem("lim_preferred_payment");
      }
    } catch {}
  }, []);
  const [billingSame, setBillingSame] = useState<boolean>(true);
  const [diffBilling, setDiffBilling] = useState({
    firstName: "",
    lastName: "",
    address: "",
    apartment: "",
    city: "",
    state: "Haryana",
    pinCode: "",
    phone: "",
  });

  // Discount Code State
  const [discountCode, setDiscountCode] = useState("");
  const [appliedDiscount, setAppliedDiscount] = useState<number>(0);
  const [discountMessage, setDiscountMessage] = useState<string | null>(null);

  // Order Submission State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderConfirmed, setOrderConfirmed] = useState<any>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Auto-detection states for PIN code
  const [isDetectingPin, setIsDetectingPin] = useState(false);
  const [pincodeDetectedInfo, setPincodeDetectedInfo] = useState<string | null>(null);
  const [isDetectingBillingPin, setIsDetectingBillingPin] = useState(false);
  const [billingPincodeDetectedInfo, setBillingPincodeDetectedInfo] = useState<string | null>(null);

  // Indian States & Union Territories List (Sorted)
  const INDIAN_STATES = [
    "Andaman and Nicobar Islands",
    "Andhra Pradesh",
    "Arunachal Pradesh",
    "Assam",
    "Bihar",
    "Chandigarh",
    "Chhattisgarh",
    "Dadra and Nagar Haveli and Daman and Diu",
    "Delhi",
    "Goa",
    "Gujarat",
    "Haryana",
    "Himachal Pradesh",
    "Jammu and Kashmir",
    "Jharkhand",
    "Karnataka",
    "Kerala",
    "Ladakh",
    "Lakshadweep",
    "Madhya Pradesh",
    "Maharashtra",
    "Manipur",
    "Meghalaya",
    "Mizoram",
    "Nagaland",
    "Odisha",
    "Puducherry",
    "Punjab",
    "Rajasthan",
    "Sikkim",
    "Tamil Nadu",
    "Telangana",
    "Tripura",
    "Uttar Pradesh",
    "Uttarakhand",
    "West Bengal",
  ];

  // Comprehensive 2-3 digit PIN prefix to state mapping for instant 0ms auto-selection
  const PIN_PREFIX_STATE_MAP: Record<string, string> = {
    // Delhi
    "11": "Delhi",

    // Haryana
    "12": "Haryana",
    "13": "Haryana",

    // Punjab & Chandigarh
    "14": "Punjab",
    "15": "Punjab",
    "16": "Chandigarh",

    // Himachal Pradesh
    "17": "Himachal Pradesh",

    // Jammu & Kashmir and Ladakh
    "18": "Jammu and Kashmir",
    "19": "Jammu and Kashmir",
    "194": "Ladakh",

    // Uttar Pradesh & Uttarakhand
    "20": "Uttar Pradesh",
    "21": "Uttar Pradesh",
    "22": "Uttar Pradesh",
    "23": "Uttar Pradesh",
    "24": "Uttar Pradesh",
    "246": "Uttarakhand",
    "247": "Uttar Pradesh",
    "248": "Uttarakhand",
    "249": "Uttarakhand",
    "25": "Uttar Pradesh",
    "26": "Uttar Pradesh",
    "262": "Uttarakhand",
    "263": "Uttarakhand",
    "27": "Uttar Pradesh",
    "28": "Uttar Pradesh",

    // Rajasthan
    "30": "Rajasthan",
    "31": "Rajasthan",
    "32": "Rajasthan",
    "33": "Rajasthan",
    "34": "Rajasthan",

    // Gujarat & Daman/Diu
    "36": "Gujarat",
    "37": "Gujarat",
    "38": "Gujarat",
    "39": "Gujarat",
    "396": "Dadra and Nagar Haveli and Daman and Diu",

    // Maharashtra & Goa
    "40": "Maharashtra",
    "403": "Goa",
    "41": "Maharashtra",
    "42": "Maharashtra",
    "43": "Maharashtra",
    "44": "Maharashtra",

    // Madhya Pradesh & Chhattisgarh
    "45": "Madhya Pradesh",
    "46": "Madhya Pradesh",
    "47": "Madhya Pradesh",
    "48": "Madhya Pradesh",
    "49": "Chhattisgarh",

    // Telangana & Andhra Pradesh
    "50": "Telangana",
    "51": "Andhra Pradesh",
    "52": "Andhra Pradesh",
    "53": "Andhra Pradesh",

    // Karnataka
    "56": "Karnataka",
    "57": "Karnataka",
    "58": "Karnataka",
    "59": "Karnataka",

    // Tamil Nadu & Puducherry
    "60": "Tamil Nadu",
    "605": "Puducherry",
    "61": "Tamil Nadu",
    "62": "Tamil Nadu",
    "63": "Tamil Nadu",
    "64": "Tamil Nadu",

    // Kerala & Lakshadweep
    "67": "Kerala",
    "68": "Kerala",
    "682": "Lakshadweep",
    "69": "Kerala",

    // West Bengal & North East & Islands
    "70": "West Bengal",
    "71": "West Bengal",
    "72": "West Bengal",
    "73": "West Bengal",
    "737": "Sikkim",
    "74": "West Bengal",
    "744": "Andaman and Nicobar Islands",
    "75": "Odisha",
    "76": "Odisha",
    "77": "Odisha",
    "78": "Assam",
    "790": "Arunachal Pradesh",
    "791": "Arunachal Pradesh",
    "792": "Arunachal Pradesh",
    "793": "Meghalaya",
    "794": "Meghalaya",
    "795": "Manipur",
    "796": "Mizoram",
    "797": "Nagaland",
    "798": "Tripura",
    "799": "Tripura",

    // Bihar & Jharkhand
    "80": "Bihar",
    "81": "Bihar",
    "814": "Jharkhand",
    "815": "Jharkhand",
    "816": "Jharkhand",
    "82": "Bihar",
    "825": "Jharkhand",
    "826": "Jharkhand",
    "827": "Jharkhand",
    "828": "Jharkhand",
    "829": "Jharkhand",
    "83": "Jharkhand",
    "84": "Bihar",
    "85": "Bihar",
  };

  // Helper to instantly determine state from PIN prefix
  const resolveStateFromPrefix = (pin: string): string | null => {
    const clean = pin.trim().replace(/\D/g, "");
    if (clean.length < 2) return null;
    if (clean.length >= 3 && PIN_PREFIX_STATE_MAP[clean.slice(0, 3)]) {
      return PIN_PREFIX_STATE_MAP[clean.slice(0, 3)];
    }
    if (PIN_PREFIX_STATE_MAP[clean.slice(0, 2)]) {
      return PIN_PREFIX_STATE_MAP[clean.slice(0, 2)];
    }
    return null;
  };

  // Auto-detect PIN code and automatically select state (+ autofill city) for Delivery
  const handlePinCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value.replace(/\D/g, "").slice(0, 6);
    setPinCode(rawVal);

    if (!rawVal) {
      setPincodeDetectedInfo(null);
      return;
    }

    // 1. Instant prefix matching (0ms latency state switch)
    const instantState = resolveStateFromPrefix(rawVal);
    if (instantState) {
      setState(instantState);
      setPincodeDetectedInfo(instantState);
    }

    // 2. Full 6-digit lookup via India Post API for city/district verification
    if (rawVal.length === 6) {
      setIsDetectingPin(true);
      fetch(`https://api.postalpincode.in/pincode/${rawVal}`)
        .then((res) => res.json())
        .then((data) => {
          if (Array.isArray(data) && data[0]?.Status === "Success" && data[0]?.PostOffice?.length > 0) {
            const office = data[0].PostOffice[0];
            const apiState = office.State;
            const apiDistrict = office.District || office.Name;

            // Match state directly with official INDIAN_STATES list
            const matchedState = INDIAN_STATES.find(
              (s) => s.toLowerCase() === apiState.toLowerCase()
            );
            if (matchedState) {
              setState(matchedState);
            } else if (instantState) {
              setState(instantState);
            }

            // Autofill city if empty
            if (!city.trim() || city === pincodeDetectedInfo?.split(",")[0]?.trim()) {
              if (apiDistrict) {
                setCity(apiDistrict);
              }
            }

            setPincodeDetectedInfo(`${apiDistrict ? `${apiDistrict}, ` : ""}${matchedState || instantState || apiState}`);

            // Upgrade live session analytics location from ISP gateway to exact verified delivery city
            try {
              const existingRaw = sessionStorage.getItem("lim_exact_geo_v1");
              const existingGeo = existingRaw ? JSON.parse(existingRaw) : null;
              if (!existingGeo || existingGeo.geoSource !== "gps") {
                sessionStorage.setItem(
                  "lim_exact_geo_v1",
                  JSON.stringify({
                    exactCity: apiDistrict || office.Name,
                    exactRegion: matchedState || instantState || apiState,
                    exactCountry: "IN",
                    geoSource: "checkout",
                    ts: Date.now(),
                  })
                );
                window.dispatchEvent(new Event("lim:exact-geo"));
              }
            } catch {}
          }
        })
        .catch(() => {
          // Fallback safely preserved via instantState
        })
        .finally(() => {
          setIsDetectingPin(false);
        });
    }
  };

  // Auto-detect PIN code and select state for Billing Address
  const handleBillingPinCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value.replace(/\D/g, "").slice(0, 6);
    const instantState = resolveStateFromPrefix(rawVal);

    setDiffBilling((prev) => ({
      ...prev,
      pinCode: rawVal,
      state: instantState || prev.state,
    }));

    if (!rawVal) {
      setBillingPincodeDetectedInfo(null);
      return;
    }

    if (instantState) {
      setBillingPincodeDetectedInfo(instantState);
    }

    if (rawVal.length === 6) {
      setIsDetectingBillingPin(true);
      fetch(`https://api.postalpincode.in/pincode/${rawVal}`)
        .then((res) => res.json())
        .then((data) => {
          if (Array.isArray(data) && data[0]?.Status === "Success" && data[0]?.PostOffice?.length > 0) {
            const office = data[0].PostOffice[0];
            const apiState = office.State;
            const apiDistrict = office.District || office.Name;

            const matchedState = INDIAN_STATES.find(
              (s) => s.toLowerCase() === apiState.toLowerCase()
            );

            setDiffBilling((prev) => ({
              ...prev,
              state: matchedState || instantState || prev.state,
              city: !prev.city.trim() ? (apiDistrict || prev.city) : prev.city,
            }));

            setBillingPincodeDetectedInfo(`${apiDistrict ? `${apiDistrict}, ` : ""}${matchedState || instantState || apiState}`);
          }
        })
        .catch(() => {})
        .finally(() => {
          setIsDetectingBillingPin(false);
        });
    }
  };

  const [isApplyingDiscount, setIsApplyingDiscount] = useState(false);

  const handleApplyDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = discountCode.trim().toUpperCase();
    if (!code) {
      setDiscountMessage("Please enter a discount code.");
      return;
    }

    setIsApplyingDiscount(true);
    try {
      const res = await fetch(`/api/discounts?code=${encodeURIComponent(code)}&amount=${cartTotal}`);
      const data = await res.json();
      if (data.valid) {
        setAppliedDiscount(data.discountAmount);
        setDiscountMessage(data.message);
      } else {
        setAppliedDiscount(0);
        setDiscountMessage(data.message || "Invalid discount code.");
      }
    } catch {
      setAppliedDiscount(0);
      setDiscountMessage("Unable to verify discount code right now. Please try again.");
    } finally {
      setIsApplyingDiscount(false);
    }
  };

  const finalTotal = Math.max(0, cartTotal - appliedDiscount);

  // Dynamically inject Razorpay Checkout SDK script
  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if (typeof window !== "undefined" && (window as any).Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !firstName || !address || !city || !pinCode || !phone) {
      setFormError("Please fill in all required contact and shipping details.");
      return;
    }

    setFormError(null);
    setIsSubmitting(true);

    // Flow 1: Cash on Delivery (COD)
    if (paymentMethod === "cod") {
      try {
        const res = await fetch("/api/order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contact: { email, emailOffers },
            delivery: { country, firstName, lastName, address, apartment, city, state, pinCode, phone },
            paymentMethod: "cod",
            paymentDetails: { status: "Pending" },
            billingAddress: billingSame ? "Same as shipping" : diffBilling,
            items: cart,
            subtotal: cartTotal,
            discount: appliedDiscount,
            total: finalTotal,
            discountCode,
          }),
        });

        const data = await res.json();
        if (data.success) {
          setOrderConfirmed({
            orderId: data.orderId,
            name: `${firstName} ${lastName}`.trim(),
            email,
            total: finalTotal,
            paymentMethod: "cod",
            address: `${address}, ${city}, ${state} - ${pinCode}`,
          });
          clearCart();
        } else {
          setFormError(data.error || "Order could not be processed. Please try again.");
        }
      } catch {
        setFormError("Network connection error. Please try again.");
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const hasSyncBoxInCart = cart.some(
      (it) =>
        it.productId === "sync-box" ||
        it.slug === "sync-box" ||
        it.slug === "hdmi-sync-box"
    );

    // Flow 2: Razorpay Secure Payment (UPI, Cards, NetBanking, Wallets, EMI)
    try {
      // 1. Ensure Razorpay Checkout SDK is loaded
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        setFormError("Could not load Razorpay payment gateway. Please check your internet connection.");
        setIsSubmitting(false);
        return;
      }

      // 2. Create order on server via Razorpay API
      const orderCreateRes = await fetch("/api/razorpay/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart,
          discountCode,
          customerEmail: email,
          customerPhone: phone,
          notes: {
            customerName: `${firstName} ${lastName}`.trim(),
            city,
            state,
            pinCode,
            preferredMethod: paymentMethod,
          },
        }),
      });

      const orderCreateData = await orderCreateRes.json();
      if (!orderCreateData.success || !orderCreateData.order) {
        setFormError(orderCreateData.error || "Could not initialize payment with Razorpay. Please try again.");
        setIsSubmitting(false);
        return;
      }

      // 3. Launch Razorpay Checkout Modal (prioritize EMI block when EMI selected)
      const options: Record<string, unknown> = {
        key: orderCreateData.keyId,
        amount: orderCreateData.order.amount,
        currency: orderCreateData.order.currency || "INR",
        name: "LIGHTINMOTION",
        description:
          paymentMethod === "emi" || hasSyncBoxInCart
            ? "Official Ambient Lighting Gear (EMI & Cards)"
            : "Official Ambient Lighting Gear",
        image: "/icon.svg",
        order_id: orderCreateData.order.id,
        prefill: {
          name: `${firstName} ${lastName}`.trim(),
          email: email,
          contact: phone,
        },
        ...(paymentMethod === "emi"
          ? {
              config: {
                display: {
                  blocks: {
                    emi: {
                      name: "Pay via Easy EMI",
                      instruments: [{ method: "emi" }],
                    },
                  },
                  sequence: ["block.emi"],
                  preferences: {
                    show_default_blocks: true,
                  },
                },
              },
            }
          : {}),
        theme: {
          color: "#000000",
        },
        modal: {
          ondismiss: () => {
            setIsSubmitting(false);
          },
        },
        handler: async (response: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          try {
            // 4. Verify HMAC SHA-256 signature on server
            const verifyRes = await fetch("/api/razorpay/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              }),
            });

            const verifyData = await verifyRes.json();
            if (!verifyData.success || !verifyData.verified) {
              setFormError("Payment signature verification failed. Please contact support with payment ID: " + response.razorpay_payment_id);
              setIsSubmitting(false);
              return;
            }

            // 5. Store completed order in database with Paid status & real transaction ID
            const orderRes = await fetch("/api/order", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                contact: { email, emailOffers },
                delivery: { country, firstName, lastName, address, apartment, city, state, pinCode, phone },
                paymentMethod: "razorpay",
                paymentDetails: {
                  transactionId: response.razorpay_payment_id,
                  razorpayOrderId: response.razorpay_order_id,
                  razorpaySignature: response.razorpay_signature,
                  status: "Paid",
                },
                billingAddress: billingSame ? "Same as shipping" : diffBilling,
                items: cart,
                subtotal: cartTotal,
                discount: appliedDiscount,
                total: finalTotal,
                discountCode,
              }),
            });

            const orderData = await orderRes.json();
            if (orderData.success) {
              setOrderConfirmed({
                orderId: orderData.orderId,
                name: `${firstName} ${lastName}`.trim(),
                email,
                total: finalTotal,
                paymentMethod: "razorpay",
                address: `${address}, ${city}, ${state} - ${pinCode}`,
              });
              clearCart();
            } else {
              setFormError("Payment received but order record creation failed. Contact support with payment ID: " + response.razorpay_payment_id);
            }
          } catch {
            setFormError("Network error while recording payment. Contact support with payment ID: " + response.razorpay_payment_id);
          } finally {
            setIsSubmitting(false);
          }
        },
      };

      const razorpayInstance = new (window as any).Razorpay(options);
      razorpayInstance.on("payment.failed", (res: any) => {
        setFormError(`Payment failed: ${res.error?.description || "Transaction was declined."}`);
        setIsSubmitting(false);
      });

      razorpayInstance.open();
    } catch (err: any) {
      setFormError(err?.message || "An unexpected error occurred while launching Razorpay.");
      setIsSubmitting(false);
    }
  };

  // ==============================================================
  // ==============================================================
  // ORDER CONFIRMED SCREEN — CLEAN SIMPLE LIGHT THEME OVER WEBSITE PAPER BG
  // ==============================================================
  if (orderConfirmed) {
    return (
      <div className="min-h-screen relative font-sans text-black py-10 sm:py-16 px-4 sm:px-6 flex flex-col items-center justify-center bg-transparent">
        <div className="w-full max-w-xl mx-auto space-y-6 animate-in fade-in zoom-in-95 duration-300">
          {/* Top Brand Link */}
          <div className="text-center">
            <Link href="/" className="inline-block">
              <span className="text-xl sm:text-2xl font-black tracking-tight text-black uppercase">
                LIGHTINMOTION
              </span>
            </Link>
          </div>

          {/* Clean Simple White Receipt Card matching Checkout theme */}
          <div className="bg-white/95 backdrop-blur-md rounded-2xl p-6 sm:p-9 border border-black/10 shadow-[0_12px_40px_rgba(0,0,0,0.06)] space-y-6">
            <div className="text-center space-y-2.5 pb-5 border-b border-neutral-200">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 mx-auto">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                </svg>
              </div>
              <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-neutral-500 font-semibold">
                Order Confirmed
              </p>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-black">
                Thank you, {orderConfirmed.name}!
              </h1>
            </div>

            {/* Clean Order Specification Rows */}
            <div className="space-y-3 text-xs sm:text-sm divide-y divide-neutral-200">
              <div className="flex justify-between items-center py-2">
                <span className="text-neutral-500 font-medium">Order Number</span>
                <span className="font-mono font-bold text-black bg-neutral-100 border border-neutral-200 px-2.5 py-1 rounded-md">
                  {orderConfirmed.orderId}
                </span>
              </div>

              <div className="flex justify-between items-center py-2 gap-4">
                <span className="text-neutral-500 font-medium">Confirmation Email</span>
                <span className="font-semibold text-black truncate">{orderConfirmed.email}</span>
              </div>

              <div className="flex justify-between items-center py-2">
                <span className="text-neutral-500 font-medium">Payment Method</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-black">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  {orderConfirmed.paymentMethod === "razorpay"
                    ? "Razorpay Secure (Prepaid)"
                    : "Cash on Delivery (COD)"}
                </span>
              </div>

              <div className="flex justify-between items-start py-2 gap-4">
                <span className="text-neutral-500 font-medium shrink-0 pt-0.5">Shipping Address</span>
                <span className="text-neutral-800 text-right text-xs leading-relaxed max-w-xs">
                  {orderConfirmed.address}
                </span>
              </div>

              <div className="flex justify-between items-baseline pt-4">
                <span className="text-sm font-bold text-black">Total Amount</span>
                <span className="text-xl sm:text-2xl font-black text-black">
                  {formatPrice(orderConfirmed.total)}
                </span>
              </div>
            </div>

            {/* Delivery & Confirmation Notice */}
            <div className="p-4 rounded-xl bg-amber-50/90 border border-amber-200 space-y-1">
              <p className="text-xs font-bold text-amber-950">
                Order Confirmation &amp; Dispatch Info
              </p>
              <p className="text-xs text-amber-900 leading-relaxed">
                Every order is confirmed with you by WhatsApp or phone call before it is shipped. Once confirmed and dispatched (standard delivery takes 7–8 days from dispatch), tracking details will be shared with you.
              </p>
            </div>

            {/* Clean Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <Link
                href="/policy/shipping"
                className="flex-1 text-center py-3 px-5 rounded-xl bg-white hover:bg-neutral-50 border border-neutral-300 text-black text-xs font-bold transition-colors cursor-pointer"
              >
                View Shipping Policy
              </Link>
              <Link
                href="/store"
                className="flex-1 text-center py-3 px-5 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Continue Shopping
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==============================================================
  // CHECKOUT PAGE — SIMPLE CLEAN THEME WITH MAIN WEBSITE PAPER BACKGROUND
  // ==============================================================
  return (
    <div className="min-h-screen bg-transparent font-sans text-[#333333] pb-12">
      
      {/* Top Header */}
      <header className="border-b border-black/10 py-4 px-6 md:px-12 bg-white/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <Link href="/" className="inline-block">
            <span className="text-xl sm:text-2xl font-black tracking-tight text-black uppercase">
              LIGHTINMOTION
            </span>
          </Link>
          <Link
            href="/store"
            className="text-xs font-semibold text-neutral-700 hover:text-black transition-colors"
          >
            ← Return to store
          </Link>
        </div>
      </header>

      {/* Main 2-Column Clean Card Layout floating over Website Paper Background */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* ========================================================== */}
        {/* LEFT COLUMN: Customer Information, Shipping & Payment Form */}
        {/* ========================================================== */}
        <div className="lg:col-span-7 bg-white/95 backdrop-blur-xs border border-black/10 rounded-2xl shadow-[0_6px_28px_rgba(0,0,0,0.05)] px-5 sm:px-9 py-7 sm:py-9 space-y-8">
          <form onSubmit={handleSubmitOrder} className="space-y-8">
            
            {/* 1. Contact Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-black">Contact</h2>
                <Link href="/store" className="text-xs text-[#005bd3] hover:underline">
                  Sign in
                </Link>
              </div>

              <div className="relative">
                <input
                  type="email"
                  required
                  placeholder="Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-3 text-sm rounded-lg border border-neutral-300 focus:border-[#005bd3] focus:ring-1 focus:ring-[#005bd3] outline-none text-black placeholder:text-neutral-400 transition-all"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border border-neutral-400 text-neutral-400 flex items-center justify-center text-[10px] cursor-help">
                  ?
                </span>
              </div>

              <label className="flex items-center gap-2 cursor-pointer text-xs text-neutral-700">
                <input
                  type="checkbox"
                  checked={emailOffers}
                  onChange={(e) => setEmailOffers(e.target.checked)}
                  className="rounded border-neutral-300 text-[#005bd3] focus:ring-[#005bd3]"
                />
                <span>Email me with news and offers</span>
              </label>
            </div>

            {/* 2. Delivery Section */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-black">Delivery</h2>
                <button
                  type="button"
                  onClick={async () => {
                    const gps = await captureAndStoreBrowserGps();
                    if (!gps) return;
                    if (gps.exactCity) setCity(gps.exactCity);
                    if (gps.exactRegion) {
                      const matched = INDIAN_STATES.find(
                        (s) => s.toLowerCase() === gps.exactRegion!.toLowerCase()
                      );
                      if (matched) setState(matched);
                    }
                  }}
                  className="text-[11px] font-semibold text-[#005bd3] hover:text-black bg-blue-50/70 hover:bg-blue-100/70 px-2.5 py-1 rounded-md transition-colors cursor-pointer"
                >
                  📍 Auto-fill current city
                </button>
              </div>

              {/* Country Select */}
              <div className="relative">
                <label className="absolute left-3.5 top-1.5 text-[10px] text-neutral-500 font-medium uppercase tracking-wider">
                  Country/Region
                </label>
                <select
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="w-full pt-5 pb-2 px-3.5 text-sm rounded-lg border border-neutral-300 focus:border-[#005bd3] focus:ring-1 focus:ring-[#005bd3] outline-none text-black bg-white cursor-pointer"
                >
                  <option value="India">India</option>
                  <option value="United States">United States</option>
                  <option value="United Kingdom">United Kingdom</option>
                  <option value="United Arab Emirates">United Arab Emirates</option>
                </select>
              </div>

              {/* First & Last Name */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="First name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full px-3.5 py-3 text-sm rounded-lg border border-neutral-300 focus:border-[#005bd3] focus:ring-1 focus:ring-[#005bd3] outline-none text-black placeholder:text-neutral-400"
                />
                <input
                  type="text"
                  placeholder="Last name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full px-3.5 py-3 text-sm rounded-lg border border-neutral-300 focus:border-[#005bd3] focus:ring-1 focus:ring-[#005bd3] outline-none text-black placeholder:text-neutral-400"
                />
              </div>

              {/* Address with Search Icon */}
              <div className="relative">
                <input
                  type="text"
                  required
                  placeholder="Address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3.5 py-3 pr-10 text-sm rounded-lg border border-neutral-300 focus:border-[#005bd3] focus:ring-1 focus:ring-[#005bd3] outline-none text-black placeholder:text-neutral-400"
                />
                <svg
                  className="w-4 h-4 text-neutral-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>

              {/* Apartment / Suite */}
              <input
                type="text"
                placeholder="Apartment, suite, etc. (optional)"
                value={apartment}
                onChange={(e) => setApartment(e.target.value)}
                className="w-full px-3.5 py-3 text-sm rounded-lg border border-neutral-300 focus:border-[#005bd3] focus:ring-1 focus:ring-[#005bd3] outline-none text-black placeholder:text-neutral-400"
              />

              {/* City, State, PIN code */}
              <div className="space-y-1.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="City"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3.5 py-3 text-sm rounded-lg border border-neutral-300 focus:border-[#005bd3] focus:ring-1 focus:ring-[#005bd3] outline-none text-black placeholder:text-neutral-400"
                  />
                  <div className="relative">
                    <select
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                      className="w-full px-3.5 py-3 text-sm rounded-lg border border-neutral-300 focus:border-[#005bd3] focus:ring-1 focus:ring-[#005bd3] outline-none text-black bg-white cursor-pointer"
                    >
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      maxLength={6}
                      placeholder="PIN code"
                      value={pinCode}
                      onChange={handlePinCodeChange}
                      className="w-full px-3.5 py-3 text-sm rounded-lg border border-neutral-300 focus:border-[#005bd3] focus:ring-1 focus:ring-[#005bd3] outline-none text-black placeholder:text-neutral-400 font-mono tracking-wider"
                    />
                    {isDetectingPin && (
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] text-neutral-400 font-sans animate-pulse">
                        Detecting...
                      </span>
                    )}
                  </div>
                </div>

                {/* Real-time State & City Auto-detection Feedback */}
                {pincodeDetectedInfo && (
                  <p className="text-[11px] text-emerald-800 font-medium flex items-center gap-1.5 px-0.5 animate-in fade-in duration-150">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                    <span>State auto-selected: <strong className="font-bold text-black">{state}</strong> ({pincodeDetectedInfo})</span>
                  </p>
                )}
              </div>

              {/* Phone Field */}
              <div className="relative">
                <input
                  type="tel"
                  required
                  placeholder="Phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-3 text-sm rounded-lg border border-neutral-300 focus:border-[#005bd3] focus:ring-1 focus:ring-[#005bd3] outline-none text-black placeholder:text-neutral-400"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full border border-neutral-400 text-neutral-400 flex items-center justify-center text-[10px] cursor-help">
                  ?
                </span>
              </div>

              {/* Save Information Checkbox */}
              <label className="flex items-center gap-2 cursor-pointer text-xs text-neutral-700">
                <input
                  type="checkbox"
                  checked={saveInfo}
                  onChange={(e) => setSaveInfo(e.target.checked)}
                  className="rounded border-neutral-300 text-[#005bd3] focus:ring-[#005bd3]"
                />
                <span>Save this information for next time</span>
              </label>
            </div>

            {/* 3. Shipping Method Section */}
            <div className="space-y-3">
              <h2 className="text-lg font-bold text-black">Shipping method</h2>
              <div className="p-4 rounded-lg bg-neutral-100 border border-neutral-200 text-xs text-neutral-600">
                {address && city && pinCode ? (
                  <div className="flex items-center justify-between text-neutral-900 font-semibold">
                    <span>✓ Standard Delivery (7–8 Days from Dispatch after WhatsApp Confirmation)</span>
                    <span className="font-bold text-emerald-800">FREE</span>
                  </div>
                ) : (
                  <span>Enter your shipping address to view available shipping methods.</span>
                )}
              </div>
            </div>

            {/* 4. Payment Section matching reference screenshot */}
            <div className="space-y-3">
              <div>
                <h2 className="text-lg font-bold text-black">Payment</h2>
                <p className="text-xs text-neutral-500">All transactions are secure and encrypted.</p>
              </div>

              <div className="border border-neutral-300 rounded-xl overflow-hidden divide-y divide-neutral-200">
                
                {/* Razorpay Secure Option */}
                <div
                  onClick={() => setPaymentMethod("razorpay")}
                  className={`p-4 cursor-pointer transition-colors ${
                    paymentMethod === "razorpay" ? "bg-[#f4f8ff]" : "bg-white hover:bg-neutral-50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-3 cursor-pointer text-sm font-semibold text-black">
                      <input
                        type="radio"
                        name="payment"
                        checked={paymentMethod === "razorpay"}
                        onChange={() => setPaymentMethod("razorpay")}
                        className="text-[#005bd3] focus:ring-[#005bd3]"
                      />
                      <span>Razorpay Secure (UPI, Card, Int&apos;l Card, Apple Pay)</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-neutral-100 border border-neutral-200 text-[10px] font-bold text-emerald-700 font-mono">
                        UPI
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-neutral-100 border border-neutral-200 text-[10px] font-bold text-blue-700 font-mono">
                        VISA
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-neutral-100 border border-neutral-200 text-[10px] font-bold text-rose-700 font-mono">
                        MC
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-neutral-100 text-[10px] font-semibold text-neutral-600">
                        +18
                      </span>
                    </div>
                  </div>

                  {paymentMethod === "razorpay" && (
                    <div className="mt-3 pt-3 border-t border-neutral-200/80 text-xs text-neutral-600 text-center py-2 animate-in fade-in">
                      You&apos;ll be redirected to Razorpay Secure (UPI, Card, Int&apos;l Card, Apple Pay) to complete your purchase
                    </div>
                  )}
                </div>

                {/* Easy EMI (Credit/Debit Card & Cardless EMI via Razorpay) */}
                {(finalTotal >= 3000 ||
                  cart.some(
                    (it) =>
                      it.productId === "sync-box" ||
                      it.slug === "sync-box" ||
                      it.slug === "hdmi-sync-box"
                  )) && (
                  <div
                    onClick={() => setPaymentMethod("emi")}
                    className={`p-4 cursor-pointer transition-colors ${
                      paymentMethod === "emi" ? "bg-[#f0fdf4]" : "bg-white hover:bg-neutral-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-3 cursor-pointer text-sm font-semibold text-black">
                        <input
                          type="radio"
                          name="payment"
                          checked={paymentMethod === "emi"}
                          onChange={() => setPaymentMethod("emi")}
                          className="text-emerald-600 focus:ring-emerald-600"
                        />
                        <span>Easy EMI (Credit / Debit Card &amp; Cardless EMI)</span>
                      </label>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 border border-emerald-200 text-[10px] font-bold text-emerald-800 shrink-0">
                        From ₹{Math.round((finalTotal * 0.0125 * Math.pow(1.0125, 12)) / (Math.pow(1.0125, 12) - 1)).toLocaleString("en-IN")}/mo
                      </span>
                    </div>
                    {paymentMethod === "emi" && (
                      <div className="mt-3 pt-3 border-t border-emerald-200/70 text-xs text-neutral-700 pl-7 space-y-1 animate-in fade-in">
                        <p className="font-semibold text-emerald-900">
                          3, 6, 9 &amp; 12 Month EMI Plans via Razorpay
                        </p>
                        <p className="text-[11px] text-neutral-600">
                          Select your bank (HDFC, ICICI, SBI, Axis, Kotak, etc.) and preferred EMI tenure inside Razorpay Checkout.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Cash on Delivery (COD) Option */}
                <div
                  onClick={() => setPaymentMethod("cod")}
                  className={`p-4 cursor-pointer transition-colors ${
                    paymentMethod === "cod" ? "bg-[#f4f8ff]" : "bg-white hover:bg-neutral-50"
                  }`}
                >
                  <label className="flex items-center gap-3 cursor-pointer text-sm font-semibold text-black">
                    <input
                      type="radio"
                      name="payment"
                      checked={paymentMethod === "cod"}
                      onChange={() => setPaymentMethod("cod")}
                      className="text-[#005bd3] focus:ring-[#005bd3]"
                    />
                    <span>Cash on Delivery (COD)</span>
                  </label>
                  {paymentMethod === "cod" && (
                    <div className="mt-2 text-xs text-neutral-600 pl-7 animate-in fade-in">
                      Pay via cash or UPI upon doorstep delivery.
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 5. Billing Address Section */}
            <div className="space-y-3">
              <h2 className="text-lg font-bold text-black">Billing address</h2>

              <div className="border border-neutral-300 rounded-xl overflow-hidden divide-y divide-neutral-200">
                <div
                  onClick={() => setBillingSame(true)}
                  className={`p-4 cursor-pointer transition-colors ${
                    billingSame ? "bg-[#f4f8ff]" : "bg-white hover:bg-neutral-50"
                  }`}
                >
                  <label className="flex items-center gap-3 cursor-pointer text-sm font-semibold text-black">
                    <input
                      type="radio"
                      name="billing"
                      checked={billingSame}
                      onChange={() => setBillingSame(true)}
                      className="text-[#005bd3] focus:ring-[#005bd3]"
                    />
                    <span>Same as shipping address</span>
                  </label>
                </div>

                <div
                  onClick={() => setBillingSame(false)}
                  className={`p-4 cursor-pointer transition-colors ${
                    !billingSame ? "bg-[#f4f8ff]" : "bg-white hover:bg-neutral-50"
                  }`}
                >
                  <label className="flex items-center gap-3 cursor-pointer text-sm font-semibold text-black">
                    <input
                      type="radio"
                      name="billing"
                      checked={!billingSame}
                      onChange={() => setBillingSame(false)}
                      className="text-[#005bd3] focus:ring-[#005bd3]"
                    />
                    <span>Use a different billing address</span>
                  </label>

                  {!billingSame && (
                    <div className="mt-4 pt-4 border-t border-neutral-200 space-y-3 animate-in fade-in">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="Billing First Name"
                          value={diffBilling.firstName}
                          onChange={(e) => setDiffBilling({ ...diffBilling, firstName: e.target.value })}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-300"
                        />
                        <input
                          type="text"
                          placeholder="Billing Last Name"
                          value={diffBilling.lastName}
                          onChange={(e) => setDiffBilling({ ...diffBilling, lastName: e.target.value })}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-300"
                        />
                      </div>
                      <input
                        type="text"
                        placeholder="Billing Street Address"
                        value={diffBilling.address}
                        onChange={(e) => setDiffBilling({ ...diffBilling, address: e.target.value })}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-300"
                      />
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            placeholder="City"
                            value={diffBilling.city}
                            onChange={(e) => setDiffBilling({ ...diffBilling, city: e.target.value })}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-300"
                          />
                          <select
                            value={diffBilling.state}
                            onChange={(e) => setDiffBilling({ ...diffBilling, state: e.target.value })}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-300 bg-white"
                          >
                            {INDIAN_STATES.map((st) => (
                              <option key={st} value={st}>{st}</option>
                            ))}
                          </select>
                          <div className="relative">
                            <input
                              type="text"
                              maxLength={6}
                              placeholder="PIN Code"
                              value={diffBilling.pinCode}
                              onChange={handleBillingPinCodeChange}
                              className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-300 font-mono"
                            />
                            {isDetectingBillingPin && (
                              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] text-neutral-400 animate-pulse">
                                Detecting...
                              </span>
                            )}
                          </div>
                        </div>
                        {billingPincodeDetectedInfo && (
                          <p className="text-[10px] text-emerald-800 font-medium flex items-center gap-1 px-0.5">
                            <span className="w-1 h-1 rounded-full bg-emerald-600"></span>
                            <span>State auto-selected: <strong className="font-bold text-black">{diffBilling.state}</strong> ({billingPincodeDetectedInfo})</span>
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Form Error Notice */}
            {formError && (
              <p className="text-xs font-bold text-red-600 bg-red-50 p-3 rounded-lg border border-red-200 animate-in fade-in">
                {formError}
              </p>
            )}

            {/* Big Blue "Pay now" CTA Button matching Shopify reference */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting || cart.length === 0}
                className="w-full bg-[#005bd3] hover:bg-[#004bb5] text-white font-bold text-base py-3.5 px-6 rounded-xl shadow-md transition-all active:scale-[0.99] cursor-pointer disabled:opacity-50 text-center"
              >
                {isSubmitting
                  ? "Processing Secure Order..."
                  : paymentMethod === "emi"
                  ? "Pay with Easy EMI"
                  : "Pay now"}
              </button>
            </div>

            {/* Bottom Footer Policy Links */}
            <div className="pt-6 border-t border-neutral-200 flex flex-wrap gap-4 text-xs text-[#005bd3]">
              <Link href="/policy/terms" className="hover:underline">Terms and policies</Link>
              <Link href="/policy/returns" className="hover:underline">Refund policy</Link>
              <Link href="/policy/privacy" className="hover:underline">Privacy policy</Link>
              <Link href="/policy/shipping" className="hover:underline">Shipping policy</Link>
            </div>

          </form>
        </div>

        {/* ========================================================== */}
        {/* RIGHT COLUMN: Order Summary & Discount Code (Shopify Style)*/}
        {/* ========================================================== */}
        <div className="lg:col-span-5 bg-white/90 backdrop-blur-xs border border-black/10 rounded-2xl shadow-[0_6px_28px_rgba(0,0,0,0.05)] px-5 sm:px-8 py-7 sm:py-8 space-y-6">
          
          {/* Cart Item Rows */}
          {cart.length === 0 ? (
            <div className="text-center py-12 text-neutral-500 space-y-2">
              <p className="text-sm font-semibold">Your cart is currently empty.</p>
              <Link href="/store" className="text-xs font-bold text-[#005bd3] hover:underline">
                Browse products
              </Link>
            </div>
          ) : (
            <div className="space-y-4 max-h-[420px] overflow-y-auto pr-2">
              {cart.map((item) => (
                <div key={item.id} className="flex items-center gap-4">
                  {/* Thumbnail with Counter Badge */}
                  <div className="relative w-16 h-16 rounded-xl overflow-hidden bg-white border border-neutral-200 shrink-0">
                    {item.image?.endsWith(".mp4") || item.image?.startsWith("data:video/") ? (
                      <video
                        src={item.image}
                        className="w-full h-full object-cover"
                        muted
                        playsInline
                        autoPlay
                        loop
                      />
                    ) : (
                      <Image
                        src={item.image || "/logo.png"}
                        alt={item.title}
                        fill
                        className="object-cover"
                      />
                    )}
                    <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-neutral-700 text-white text-[10px] font-bold flex items-center justify-center">
                      {item.quantity}
                    </span>
                  </div>

                  {/* Title & Variant */}
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-bold text-black truncate">{item.title}</h3>
                    <p className="text-xs text-neutral-500 font-medium truncate">{item.variantName}</p>
                  </div>

                  {/* Price */}
                  <span className="text-sm font-semibold text-black shrink-0">
                    {formatPrice(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Discount Code Input matching reference */}
          <form onSubmit={handleApplyDiscount} className="flex gap-2 pt-2 border-t border-neutral-200">
            <input
              type="text"
              placeholder="Discount code"
              value={discountCode}
              onChange={(e) => setDiscountCode(e.target.value)}
              className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-neutral-300 focus:border-[#005bd3] focus:ring-1 focus:ring-[#005bd3] outline-none text-black bg-white"
            />
            <button
              type="submit"
              disabled={isApplyingDiscount}
              className="px-5 py-2.5 rounded-lg bg-neutral-200 hover:bg-neutral-300 text-xs font-bold text-neutral-800 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isApplyingDiscount ? "Applying..." : "Apply"}
            </button>
          </form>

          {discountMessage && (
            <p className="text-xs font-semibold text-[#005bd3]">{discountMessage}</p>
          )}

          {/* Price Calculation Rows */}
          <div className="border-t border-neutral-200 pt-4 space-y-2.5 text-sm">
            <div className="flex justify-between text-neutral-600">
              <span>Subtotal</span>
              <span className="font-semibold text-black">{formatPrice(cartTotal)}</span>
            </div>

            {appliedDiscount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span className="font-semibold">-{formatPrice(appliedDiscount)}</span>
              </div>
            )}

            <div className="flex justify-between text-neutral-600">
              <span className="flex items-center gap-1">
                <span>Shipping</span>
                <span className="w-3.5 h-3.5 rounded-full border border-neutral-400 text-neutral-400 flex items-center justify-center text-[9px] cursor-help">
                  ?
                </span>
              </span>
              <span className="font-semibold text-neutral-800">
                {address && city && pinCode ? "FREE" : "Enter shipping address"}
              </span>
            </div>

            <div className="border-t border-neutral-200 pt-3 flex items-baseline justify-between text-black">
              <span className="text-base font-bold">Total</span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs text-neutral-500 font-bold">INR</span>
                <span className="text-xl sm:text-2xl font-black">{formatPrice(finalTotal)}</span>
              </div>
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}
