"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { useLocalization } from "@/context/LocalizationContext";

export default function CheckoutPage() {
  const { cart, cartCount, cartTotal, clearCart, closeCart } = useCart();
  const { formatPrice } = useLocalization();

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
  const [address, setAddress] = useState("");
  const [apartment, setApartment] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("Haryana");
  const [pinCode, setPinCode] = useState("");
  const [phone, setPhone] = useState("");
  const [saveInfo, setSaveInfo] = useState(false);

  // Payment & Billing State
  const [paymentMethod, setPaymentMethod] = useState<"razorpay" | "cod">("razorpay");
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

  // Indian States List
  const INDIAN_STATES = [
    "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh",
    "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
    "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra",
    "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab",
    "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
    "Uttar Pradesh", "Uttarakhand", "West Bengal"
  ];

  const handleApplyDiscount = (e: React.FormEvent) => {
    e.preventDefault();
    const code = discountCode.trim().toUpperCase();
    if (code === "DIWALI10" || code === "LIGHT10" || code === "WELCOME10") {
      const discount = Math.round(cartTotal * 0.1);
      setAppliedDiscount(discount);
      setDiscountMessage(`Coupon "${code}" applied (-10%)!`);
    } else if (code === "FREESHIP") {
      setDiscountMessage(`Coupon "${code}" applied: Free Priority Air Shipping!`);
    } else {
      setDiscountMessage("Invalid discount code. Try LIGHT10 for 10% off.");
    }
  };

  const finalTotal = Math.max(0, cartTotal - appliedDiscount);

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !firstName || !address || !city || !pinCode || !phone) {
      setFormError("Please fill in all required contact and shipping details.");
      return;
    }

    setFormError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contact: { email, emailOffers },
          delivery: { country, firstName, lastName, address, apartment, city, state, pinCode, phone },
          paymentMethod,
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
          paymentMethod,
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
  };

  // ==============================================================
  // ORDER CONFIRMED SCREEN
  // ==============================================================
  if (orderConfirmed) {
    return (
      <div className="min-h-screen bg-white font-sans text-black py-16 px-4 sm:px-6">
        <div className="max-w-2xl mx-auto space-y-8">
          <Link href="/" className="inline-block">
            <span className="text-2xl font-black tracking-tight text-black">LIGHTINMOTION</span>
          </Link>

          <div className="bg-neutral-50 rounded-2xl p-6 sm:p-8 border border-neutral-200 space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xl font-bold">
                ✓
              </div>
              <div>
                <span className="text-xs font-mono text-neutral-500 uppercase">Order Confirmed</span>
                <h1 className="text-2xl font-black text-black">Thank you, {orderConfirmed.name}!</h1>
              </div>
            </div>

            <div className="border-t border-b border-neutral-200 py-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-neutral-500">Order Number</span>
                <span className="font-mono font-bold text-black">{orderConfirmed.orderId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Confirmation Sent To</span>
                <span className="font-semibold text-black">{orderConfirmed.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Payment Option</span>
                <span className="font-semibold text-black">
                  {orderConfirmed.paymentMethod === "razorpay" ? "Razorpay Secure (Prepaid)" : "Cash on Delivery (COD)"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Shipping Address</span>
                <span className="font-semibold text-black text-right max-w-xs">{orderConfirmed.address}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-neutral-200 text-base font-black">
                <span>Total Amount</span>
                <span className="text-black">{formatPrice(orderConfirmed.total)}</span>
              </div>
            </div>

            <p className="text-xs text-neutral-600 leading-relaxed">
              Your ambient lighting hardware is being bench-tested at our Bengaluru facility. We will send courier dispatch and live tracking updates directly to your email and WhatsApp.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Link
                href="/policy/shipping"
                className="flex-1 text-center py-3 px-4 rounded-xl bg-black text-white text-xs font-bold hover:bg-neutral-800 transition-colors"
              >
                Track Live Order Status
              </Link>
              <Link
                href="/store"
                className="flex-1 text-center py-3 px-4 rounded-xl bg-white border border-neutral-300 text-black text-xs font-bold hover:bg-neutral-100 transition-colors"
              >
                Continue Browsing Store
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==============================================================
  // CHECKOUT PAGE
  // ==============================================================
  return (
    <div className="min-h-screen bg-white font-sans text-[#333333]">
      
      {/* Top Header matching reference */}
      <header className="border-b border-neutral-200 py-4 px-6 md:px-12 bg-white">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <Link href="/" className="inline-block">
            <span className="text-xl sm:text-2xl font-black tracking-tight text-black uppercase">
              LIGHTINMOTION
            </span>
          </Link>
          <Link
            href="/store"
            className="text-xs font-semibold text-neutral-600 hover:text-black transition-colors"
          >
            ← Return to store
          </Link>
        </div>
      </header>

      {/* Main 2-Column Shopify-Style Layout */}
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 min-h-[calc(100vh-65px)]">
        
        {/* ========================================================== */}
        {/* LEFT COLUMN: Customer Information, Shipping & Payment Form */}
        {/* ========================================================== */}
        <div className="lg:col-span-7 px-6 sm:px-12 py-8 sm:py-10 space-y-8">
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
              <h2 className="text-lg font-bold text-black">Delivery</h2>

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
                <input
                  type="text"
                  required
                  placeholder="PIN code"
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value)}
                  className="w-full px-3.5 py-3 text-sm rounded-lg border border-neutral-300 focus:border-[#005bd3] focus:ring-1 focus:ring-[#005bd3] outline-none text-black placeholder:text-neutral-400"
                />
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
                    <span>✓ Free Express Air Delivery (2 – 4 Business Days)</span>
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
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="City"
                          value={diffBilling.city}
                          onChange={(e) => setDiffBilling({ ...diffBilling, city: e.target.value })}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-300"
                        />
                        <input
                          type="text"
                          placeholder="PIN Code"
                          value={diffBilling.pinCode}
                          onChange={(e) => setDiffBilling({ ...diffBilling, pinCode: e.target.value })}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-neutral-300"
                        />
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
                {isSubmitting ? "Processing Secure Order..." : "Pay now"}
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
        <div className="lg:col-span-5 bg-[#fafafa] border-t lg:border-t-0 lg:border-l border-neutral-200 px-6 sm:px-10 py-8 sm:py-10 space-y-6">
          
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
                    <Image
                      src={item.image}
                      alt={item.title}
                      fill
                      className="object-cover"
                    />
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
              className="px-5 py-2.5 rounded-lg bg-neutral-200 hover:bg-neutral-300 text-xs font-bold text-neutral-800 transition-colors cursor-pointer"
            >
              Apply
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
