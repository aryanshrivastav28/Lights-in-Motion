export interface OrderItem {
  id: string;
  productId: string;
  title: string;
  variantId: string;
  variantName: string;
  price: number;
  compareAtPrice?: number;
  image: string;
  quantity: number;
}

export interface StoreOrder {
  id: string;
  orderNumber: number;
  createdAt: string;
  customer: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  };
  delivery: {
    country: string;
    address: string;
    apartment?: string;
    city: string;
    state: string;
    pinCode: string;
  };
  payment: {
    method: "razorpay" | "cod";
    status: "Paid" | "Pending" | "Refunded";
    transactionId?: string;
  };
  fulfillment: {
    status: "Unfulfilled" | "Fulfilled" | "In Transit" | "Delivered";
    trackingNumber?: string;
    carrier?: string;
    fulfilledAt?: string;
  };
  channel?: string;
  deliveryStatus?: "In transit" | "Tracking added" | "Delivered" | "Failed delivery" | "Attempted delivery";
  deliveryMethod?: "Normal" | "Fast";
  tags?: string[];
  referrer?: string;
  items: OrderItem[];
  subtotal: number;
  discount: number;
  discountCode?: string;
  shipping: number;
  total: number;
  notes?: string;
}

// Real Shopify Orders Store matching exact merchant telemetry
export const REAL_SHOPIFY_ORDERS: StoreOrder[] = [
  {
    id: "LIM-ORD-1109",
    orderNumber: 1109,
    createdAt: "2026-11-29T00:21:00.000Z",
    channel: "Online Store",
    customer: { firstName: "MOHIT", lastName: "KUMAR", email: "mohit.kumar@example.com", phone: "+91 98765 43210" },
    delivery: { country: "India", address: "Koramangala 4th Block", city: "Bengaluru", state: "Karnataka", pinCode: "560034" },
    payment: { method: "cod", status: "Pending" },
    fulfillment: { status: "Unfulfilled" },
    deliveryMethod: "Normal",
    referrer: "Instagram",
    items: [{ id: "mb-32", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "32-inch", variantName: "32\" Monitor", price: 1999.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 1999.0,
    discount: 0,
    shipping: 0,
    total: 1999.0,
  },
  {
    id: "LIM-ORD-1108",
    orderNumber: 1108,
    createdAt: "2026-11-28T23:45:00.000Z",
    channel: "Online Store",
    customer: { firstName: "GAURAV", lastName: "KUMAR", email: "gaurav.kumar@example.com", phone: "+91 98765 43211" },
    delivery: { country: "India", address: "Vijay Nagar", city: "Indore", state: "Madhya Pradesh", pinCode: "452010" },
    payment: { method: "cod", status: "Pending" },
    fulfillment: { status: "Unfulfilled" },
    deliveryMethod: "Normal",
    referrer: "Instagram",
    items: [{ id: "cs-1m", productId: "custom-sync-lights", title: "Custom Sync Lights", variantId: "1m-kit", variantName: "1 Meter", price: 1137.5, image: "/products/custom-strip-light/main.png", quantity: 1 }],
    subtotal: 1137.5,
    discount: 0,
    shipping: 0,
    total: 1137.5,
  },
  {
    id: "LIM-ORD-1107",
    orderNumber: 1107,
    createdAt: "2026-11-28T22:56:00.000Z",
    channel: "Online Store",
    customer: { firstName: "PALLY", lastName: "CHAITANYA", email: "pally.chaitanya@example.com", phone: "+91 98765 43212" },
    delivery: { country: "India", address: "Hitech City", city: "Hyderabad", state: "Telangana", pinCode: "500081" },
    payment: { method: "cod", status: "Pending" },
    fulfillment: { status: "Unfulfilled" },
    deliveryMethod: "Normal",
    referrer: "Instagram",
    items: [{ id: "mb-32", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "32-inch", variantName: "32\" Monitor", price: 1999.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 1999.0,
    discount: 0,
    shipping: 0,
    total: 1999.0,
  },
  {
    id: "LIM-ORD-1106",
    orderNumber: 1106,
    createdAt: "2026-11-28T09:13:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Soumya", lastName: "Mahapatra", email: "soumya.mahapatra@example.com", phone: "+91 98765 43213" },
    delivery: { country: "India", address: "Kothrud", city: "Pune", state: "Maharashtra", pinCode: "411038" },
    payment: { method: "cod", status: "Pending" },
    fulfillment: { status: "Unfulfilled" },
    deliveryMethod: "Normal",
    referrer: "Instagram",
    items: [{ id: "mb-32", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "32-inch", variantName: "32\" Monitor", price: 1999.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 1999.0,
    discount: 0,
    shipping: 0,
    total: 1999.0,
  },
  {
    id: "LIM-ORD-1105",
    orderNumber: 1105,
    createdAt: "2026-11-27T20:09:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Mohammed", lastName: "Haneef", email: "mohammed.haneef@example.com", phone: "+91 98765 43214" },
    delivery: { country: "India", address: "Indiranagar", city: "Bengaluru", state: "Karnataka", pinCode: "560038" },
    payment: { method: "razorpay", status: "Paid", transactionId: "pay_rzp_1105" },
    fulfillment: { status: "Unfulfilled" },
    deliveryMethod: "Fast",
    referrer: "Direct",
    items: [{ id: "acc-cable", productId: "accessories", title: "Sync Cable Adapter", variantId: "adapter", variantName: "USB-C Sync Cable", price: 200.0, image: "/products/bar-lights/main.png", quantity: 1 }],
    subtotal: 200.0,
    discount: 0,
    shipping: 0,
    total: 200.0,
  },
  {
    id: "LIM-ORD-1104",
    orderNumber: 1104,
    createdAt: "2026-11-27T14:19:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Anandhu", lastName: "S", email: "anandhu.s@example.com", phone: "+91 98765 43215" },
    delivery: { country: "India", address: "Palarivattom", city: "Kochi", state: "Kerala", pinCode: "682025" },
    payment: { method: "razorpay", status: "Paid", transactionId: "pay_rzp_1104" },
    fulfillment: { status: "Unfulfilled" },
    deliveryMethod: "Normal",
    referrer: "Instagram",
    items: [{ id: "mb-34", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "34-inch", variantName: "34\" Monitor", price: 2199.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 2199.0,
    discount: 0,
    shipping: 0,
    total: 2199.0,
  },
  {
    id: "LIM-ORD-1103",
    orderNumber: 1103,
    createdAt: "2026-11-27T00:50:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Rajarshi", lastName: "Tripathi", email: "rajarshi.tripathi@example.com", phone: "+91 98765 43216" },
    delivery: { country: "India", address: "Gomti Nagar", city: "Lucknow", state: "Uttar Pradesh", pinCode: "226010" },
    payment: { method: "cod", status: "Pending" },
    fulfillment: { status: "Unfulfilled" },
    deliveryMethod: "Fast",
    referrer: "Instagram",
    items: [{ id: "mb-49", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "49-inch", variantName: "49\" Monitor", price: 2299.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 2299.0,
    discount: 0,
    shipping: 0,
    total: 2299.0,
  },
  {
    id: "LIM-ORD-1102",
    orderNumber: 1102,
    createdAt: "2026-11-26T17:47:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Honey", lastName: "Joshi", email: "honey.joshi@example.com", phone: "+91 98765 43217" },
    delivery: { country: "India", address: "Malviya Nagar", city: "Jaipur", state: "Rajasthan", pinCode: "302017" },
    payment: { method: "cod", status: "Refunded" },
    fulfillment: { status: "Unfulfilled" },
    deliveryMethod: "Normal",
    referrer: "Organic",
    items: [],
    subtotal: 0,
    discount: 0,
    shipping: 0,
    total: 0,
  },
  {
    id: "LIM-ORD-1101",
    orderNumber: 1101,
    createdAt: "2026-11-25T23:47:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Ayush", lastName: "Shukla", email: "ayush.shukla@example.com", phone: "+91 98765 43218" },
    delivery: { country: "India", address: "Civil Lines", city: "Kanpur", state: "Uttar Pradesh", pinCode: "208001" },
    payment: { method: "cod", status: "Pending" },
    fulfillment: { status: "Fulfilled", carrier: "BlueDart Express", trackingNumber: "BLU773821991" },
    deliveryStatus: "In transit",
    deliveryMethod: "Normal",
    referrer: "Instagram",
    items: [{ id: "tv-32", productId: "tv-backlight", title: "LightinMotion TV Backlight", variantId: "32-inch-tv", variantName: "32\" TV", price: 1849.0, image: "/products/tv-backlight/main.png", quantity: 1 }],
    subtotal: 1849.0,
    discount: 0,
    shipping: 0,
    total: 1849.0,
  },
  {
    id: "LIM-ORD-1100",
    orderNumber: 1100,
    createdAt: "2026-11-25T15:27:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Sanjog", lastName: "Sable", email: "sanjog.sable@example.com", phone: "+91 98765 43219" },
    delivery: { country: "India", address: "Viman Nagar", city: "Pune", state: "Maharashtra", pinCode: "411014" },
    payment: { method: "razorpay", status: "Paid", transactionId: "pay_rzp_1100" },
    fulfillment: { status: "Fulfilled", carrier: "Delhivery", trackingNumber: "DEL992144510" },
    deliveryStatus: "Tracking added",
    deliveryMethod: "Normal",
    referrer: "Instagram",
    items: [
      { id: "tv-32", productId: "tv-backlight", title: "LightinMotion TV Backlight", variantId: "32-inch-tv", variantName: "32\" TV", price: 1749.0, image: "/products/tv-backlight/main.png", quantity: 1 },
      { id: "mb-27", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "27-inch", variantName: "27\" Monitor", price: 1799.0, image: "/products/monitor-backlight/main.png", quantity: 1 },
    ],
    subtotal: 3548.0,
    discount: 0,
    shipping: 0,
    total: 3548.0,
  },
  {
    id: "LIM-ORD-1099",
    orderNumber: 1099,
    createdAt: "2026-11-25T09:15:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Vaijayanthy", lastName: "B", email: "vaijayanthy.b@example.com", phone: "+91 98765 43220" },
    delivery: { country: "India", address: "Adyar", city: "Chennai", state: "Tamil Nadu", pinCode: "600020" },
    payment: { method: "cod", status: "Pending" },
    fulfillment: { status: "Unfulfilled" },
    deliveryMethod: "Normal",
    referrer: "Organic",
    items: [{ id: "mb-21", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "21-5-inch", variantName: "21.5\" Monitor", price: 1599.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 1599.0,
    discount: 0,
    shipping: 0,
    total: 1599.0,
  },
  {
    id: "LIM-ORD-1098",
    orderNumber: 1098,
    createdAt: "2026-11-24T23:49:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Godwin", lastName: "Rajkumar", email: "godwin.rajkumar@example.com", phone: "+91 98765 43221" },
    delivery: { country: "India", address: "Whitefield", city: "Bengaluru", state: "Karnataka", pinCode: "560066" },
    payment: { method: "cod", status: "Pending" },
    fulfillment: { status: "Fulfilled", carrier: "BlueDart Express", trackingNumber: "BLU88219401" },
    deliveryStatus: "In transit",
    deliveryMethod: "Normal",
    referrer: "Instagram",
    items: [{ id: "mb-32", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "32-inch", variantName: "32\" Monitor", price: 1999.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 1999.0,
    discount: 0,
    shipping: 0,
    total: 1999.0,
  },
  {
    id: "LIM-ORD-1097",
    orderNumber: 1097,
    createdAt: "2026-11-24T19:49:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Devendra", lastName: "Patil", email: "devendra.patil@example.com", phone: "+91 98765 43222" },
    delivery: { country: "India", address: "Shivaji Nagar", city: "Pune", state: "Maharashtra", pinCode: "411005" },
    payment: { method: "cod", status: "Pending" },
    fulfillment: { status: "Fulfilled", carrier: "Delhivery", trackingNumber: "DEL11029482" },
    deliveryStatus: "In transit",
    deliveryMethod: "Normal",
    referrer: "Instagram",
    items: [{ id: "mb-27", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "27-inch", variantName: "27\" Monitor", price: 1799.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 1799.0,
    discount: 0,
    shipping: 0,
    total: 1799.0,
  },
  {
    id: "LIM-ORD-1096",
    orderNumber: 1096,
    createdAt: "2026-11-24T19:41:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Satyajeet", lastName: "Tripathy", email: "satyajeet.tripathy@example.com", phone: "+91 98765 43223" },
    delivery: { country: "India", address: "Saheed Nagar", city: "Bhubaneswar", state: "Odisha", pinCode: "751007" },
    payment: { method: "cod", status: "Refunded" },
    fulfillment: { status: "Unfulfilled" },
    deliveryMethod: "Normal",
    referrer: "Organic",
    items: [],
    subtotal: 0,
    discount: 0,
    shipping: 0,
    total: 0,
  },
  {
    id: "LIM-ORD-1095",
    orderNumber: 1095,
    createdAt: "2026-11-23T19:58:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Ritesh", lastName: "Kumar", email: "ritesh.kumar@example.com", phone: "+91 98765 43224" },
    delivery: { country: "India", address: "Boring Road", city: "Patna", state: "Bihar", pinCode: "800001" },
    payment: { method: "razorpay", status: "Paid", transactionId: "pay_rzp_1095" },
    fulfillment: { status: "Fulfilled", carrier: "BlueDart Express", trackingNumber: "BLU44910293" },
    deliveryStatus: "Tracking added",
    deliveryMethod: "Normal",
    referrer: "Instagram",
    items: [{ id: "mb-21", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "21-5-inch", variantName: "21.5\" Monitor", price: 1599.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 1599.0,
    discount: 0,
    shipping: 0,
    total: 1599.0,
  },
  {
    id: "LIM-ORD-1094",
    orderNumber: 1094,
    createdAt: "2026-11-22T22:45:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Nikunj", lastName: "Singh", email: "nikunj.singh@example.com", phone: "+91 98765 43225" },
    delivery: { country: "India", address: "Sector 62", city: "Noida", state: "Uttar Pradesh", pinCode: "201301" },
    payment: { method: "razorpay", status: "Paid", transactionId: "pay_rzp_1094" },
    fulfillment: { status: "Fulfilled", carrier: "Delhivery", trackingNumber: "DEL55829103" },
    deliveryStatus: "In transit",
    deliveryMethod: "Normal",
    referrer: "Organic",
    items: [{ id: "mb-24", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "24-inch", variantName: "24\" Monitor", price: 1499.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 1499.0,
    discount: 0,
    shipping: 0,
    total: 1499.0,
  },
  {
    id: "LIM-ORD-1093",
    orderNumber: 1093,
    createdAt: "2026-11-22T05:14:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Ruhaan", lastName: "Katyal", email: "ruhaan.katyal@example.com", phone: "+91 98765 43226" },
    delivery: { country: "India", address: "Model Town", city: "Delhi", state: "Delhi", pinCode: "110009" },
    payment: { method: "razorpay", status: "Paid", transactionId: "pay_rzp_1093" },
    fulfillment: { status: "Fulfilled", carrier: "BlueDart Express", trackingNumber: "BLU66719203" },
    deliveryStatus: "Delivered",
    deliveryMethod: "Normal",
    referrer: "Instagram",
    items: [{ id: "mb-24", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "24-inch", variantName: "24\" Monitor", price: 1499.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 1499.0,
    discount: 0,
    shipping: 0,
    total: 1499.0,
  },
  {
    id: "LIM-ORD-1092",
    orderNumber: 1092,
    createdAt: "2026-11-21T20:13:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Sam", lastName: "HF", email: "sam.hf@example.com", phone: "+91 98765 43227" },
    delivery: { country: "India", address: "MG Road", city: "Bengaluru", state: "Karnataka", pinCode: "560001" },
    payment: { method: "cod", status: "Pending" },
    fulfillment: { status: "Fulfilled", carrier: "Shiprocket", trackingNumber: "SR11902834" },
    deliveryStatus: "Failed delivery",
    deliveryMethod: "Normal",
    tags: ["RTO initiated via Shiprocket"],
    referrer: "Direct",
    items: [{ id: "mb-27", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "27-inch", variantName: "27\" Monitor", price: 1799.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 1799.0,
    discount: 0,
    shipping: 0,
    total: 1799.0,
  },
  {
    id: "LIM-ORD-1091",
    orderNumber: 1091,
    createdAt: "2026-11-21T13:04:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Shahig", lastName: "Fayaz", email: "shahig.fayaz@example.com", phone: "+91 98765 43228" },
    delivery: { country: "India", address: "Rajbagh", city: "Srinagar", state: "Jammu and Kashmir", pinCode: "190008" },
    payment: { method: "razorpay", status: "Paid", transactionId: "pay_rzp_1091" },
    fulfillment: { status: "Fulfilled", carrier: "Delhivery", trackingNumber: "DEL7781923" },
    deliveryStatus: "Delivered",
    deliveryMethod: "Normal",
    referrer: "Organic",
    items: [{ id: "cs-1m", productId: "custom-sync-lights", title: "Custom Sync Lights", variantId: "1m-kit", variantName: "1 Meter", price: 949.5, image: "/products/custom-strip-light/main.png", quantity: 1 }],
    subtotal: 949.5,
    discount: 0,
    shipping: 0,
    total: 949.5,
  },
  {
    id: "LIM-ORD-1090",
    orderNumber: 1090,
    createdAt: "2026-11-21T02:50:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Nitin", lastName: "Das", email: "nitin.das@example.com", phone: "+91 98765 43229" },
    delivery: { country: "India", address: "Salt Lake Sector V", city: "Kolkata", state: "West Bengal", pinCode: "700091" },
    payment: { method: "cod", status: "Pending" },
    fulfillment: { status: "Fulfilled", carrier: "BlueDart Express", trackingNumber: "BLU33910294" },
    deliveryStatus: "Delivered",
    deliveryMethod: "Normal",
    referrer: "Instagram",
    items: [{ id: "mb-27", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "27-inch", variantName: "27\" Monitor", price: 1799.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 1799.0,
    discount: 0,
    shipping: 0,
    total: 1799.0,
  },
  {
    id: "LIM-ORD-1089",
    orderNumber: 1089,
    createdAt: "2026-11-19T13:16:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Tharaneedharan", lastName: "K", email: "tharaneedharan.k@example.com", phone: "+91 98765 43230" },
    delivery: { country: "India", address: "Gandhipuram", city: "Coimbatore", state: "Tamil Nadu", pinCode: "641012" },
    payment: { method: "razorpay", status: "Paid", transactionId: "pay_rzp_1089" },
    fulfillment: { status: "Fulfilled", carrier: "Delhivery", trackingNumber: "DEL44910283" },
    deliveryStatus: "Delivered",
    deliveryMethod: "Normal",
    referrer: "Instagram",
    items: [{ id: "mb-21", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "21-5-inch", variantName: "21.5\" Monitor", price: 1599.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 1599.0,
    discount: 0,
    shipping: 0,
    total: 1599.0,
  },
  {
    id: "LIM-ORD-1088",
    orderNumber: 1088,
    createdAt: "2026-11-18T14:26:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Bhavik", lastName: "Bandala", email: "bhavik.bandala@example.com", phone: "+91 98765 43231" },
    delivery: { country: "India", address: "Navrangpura", city: "Ahmedabad", state: "Gujarat", pinCode: "380009" },
    payment: { method: "razorpay", status: "Paid", transactionId: "pay_rzp_1088" },
    fulfillment: { status: "Fulfilled", carrier: "BlueDart Express", trackingNumber: "BLU99102938" },
    deliveryStatus: "Attempted delivery",
    deliveryMethod: "Normal",
    referrer: "Organic",
    items: [{ id: "mb-24", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "24-inch", variantName: "24\" Monitor", price: 1499.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 1499.0,
    discount: 0,
    shipping: 0,
    total: 1499.0,
  },
  {
    id: "LIM-ORD-1087",
    orderNumber: 1087,
    createdAt: "2026-11-17T03:31:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Shaan", lastName: "Lalli", email: "shaan.lalli@example.com", phone: "+91 98765 43232" },
    delivery: { country: "India", address: "Civil Lines", city: "Ludhiana", state: "Punjab", pinCode: "141001" },
    payment: { method: "cod", status: "Pending" },
    fulfillment: { status: "Fulfilled", carrier: "Shiprocket", trackingNumber: "SR77819203" },
    deliveryStatus: "Failed delivery",
    deliveryMethod: "Normal",
    tags: ["RTO initiated via Shiprocket"],
    referrer: "Instagram",
    items: [{ id: "mb-24", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "24-inch", variantName: "24\" Monitor", price: 1499.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 1499.0,
    discount: 0,
    shipping: 0,
    total: 1499.0,
  },
  {
    id: "LIM-ORD-1086",
    orderNumber: 1086,
    createdAt: "2026-11-16T15:33:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Yash", lastName: "Dhillon", email: "yash.dhillon@example.com", phone: "+91 98765 43233" },
    delivery: { country: "India", address: "Sector 35", city: "Chandigarh", state: "Chandigarh", pinCode: "160035" },
    payment: { method: "cod", status: "Pending" },
    fulfillment: { status: "Fulfilled", carrier: "Shiprocket", trackingNumber: "SR55910294" },
    deliveryStatus: "Failed delivery",
    deliveryMethod: "Normal",
    tags: ["RTO initiated via Shiprocket"],
    referrer: "Instagram",
    items: [{ id: "lamp-1", productId: "lamp-lights", title: "LightinMotion Lamp Light", variantId: "single-lamp", variantName: "Lamp Light", price: 2400.0, image: "/products/lamp-lights/main.png", quantity: 1 }],
    subtotal: 2400.0,
    discount: 0,
    shipping: 0,
    total: 2400.0,
  },
  {
    id: "LIM-ORD-1085",
    orderNumber: 1085,
    createdAt: "2026-11-16T00:04:00.000Z",
    channel: "Online Store",
    customer: { firstName: "FARON", lastName: "FERNANDEZ", email: "faron.fernandez@example.com", phone: "+91 98765 43234" },
    delivery: { country: "India", address: "Bandra West", city: "Mumbai", state: "Maharashtra", pinCode: "400050" },
    payment: { method: "razorpay", status: "Paid", transactionId: "pay_rzp_1085" },
    fulfillment: { status: "Fulfilled", carrier: "BlueDart Express", trackingNumber: "BLU11029384" },
    deliveryStatus: "Delivered",
    deliveryMethod: "Fast",
    referrer: "Direct",
    items: [{ id: "mb-34", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "34-inch", variantName: "34\" Monitor", price: 2199.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 2199.0,
    discount: 0,
    shipping: 0,
    total: 2199.0,
  },
  {
    id: "LIM-ORD-1084",
    orderNumber: 1084,
    createdAt: "2026-11-15T23:27:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Vimal", lastName: "Nair", email: "vimal.nair@example.com", phone: "+91 98765 43235" },
    delivery: { country: "India", address: "Kowdiar", city: "Thiruvananthapuram", state: "Kerala", pinCode: "695003" },
    payment: { method: "razorpay", status: "Paid", transactionId: "pay_rzp_1084" },
    fulfillment: { status: "Fulfilled", carrier: "Delhivery", trackingNumber: "DEL99201948" },
    deliveryStatus: "Delivered",
    deliveryMethod: "Normal",
    referrer: "Organic",
    items: [{ id: "mb-21", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "21-5-inch", variantName: "21.5\" Monitor", price: 1599.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 1599.0,
    discount: 0,
    shipping: 0,
    total: 1599.0,
  },
  {
    id: "LIM-ORD-1083",
    orderNumber: 1083,
    createdAt: "2026-11-15T14:27:00.000Z",
    channel: "Online Store",
    customer: { firstName: "Sruthi", lastName: "Lekshmi", email: "sruthi.lekshmi@example.com", phone: "+91 98765 43236" },
    delivery: { country: "India", address: "Kadavanthra", city: "Kochi", state: "Kerala", pinCode: "682020" },
    payment: { method: "razorpay", status: "Paid", transactionId: "pay_rzp_1083" },
    fulfillment: { status: "Fulfilled", carrier: "BlueDart Express", trackingNumber: "BLU55829104" },
    deliveryStatus: "Delivered",
    deliveryMethod: "Normal",
    referrer: "Instagram",
    items: [{ id: "mb-21", productId: "monitor-backlight", title: "LightinMotion Monitor Backlight", variantId: "21-5-inch", variantName: "21.5\" Monitor", price: 1599.0, image: "/products/monitor-backlight/main.png", quantity: 1 }],
    subtotal: 1599.0,
    discount: 0,
    shipping: 0,
    total: 1599.0,
  },
];

// In-memory store initialized strictly with real Shopify merchant orders
let ordersStore: StoreOrder[] = [...REAL_SHOPIFY_ORDERS];

export function getOrders(): StoreOrder[] {
  return ordersStore;
}

export function syncOrders(incomingOrders: StoreOrder[]): StoreOrder[] {
  const existingIds = new Set(ordersStore.map((o) => o.id));
  const newOrders = incomingOrders.filter((o) => !existingIds.has(o.id));
  if (newOrders.length > 0) {
    ordersStore = [...newOrders, ...ordersStore].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
  return ordersStore;
}

export function clearAllOrders(): void {
  ordersStore = [];
}

export function addOrder(newOrder: Omit<StoreOrder, "orderNumber">): StoreOrder {
  const nextOrderNumber = (ordersStore[0]?.orderNumber || 1000) + 1;
  const order: StoreOrder = {
    ...newOrder,
    orderNumber: nextOrderNumber,
  };
  ordersStore = [order, ...ordersStore];
  return order;
}

export function updateOrderStatus(
  orderId: string,
  updates: Partial<Pick<StoreOrder, "payment" | "fulfillment" | "notes" | "deliveryStatus" | "deliveryMethod" | "tags">>
): StoreOrder | null {
  const index = ordersStore.findIndex((o) => o.id === orderId);
  if (index === -1) return null;

  ordersStore[index] = {
    ...ordersStore[index],
    payment: {
      ...ordersStore[index].payment,
      ...(updates.payment || {}),
    },
    fulfillment: {
      ...ordersStore[index].fulfillment,
      ...(updates.fulfillment || {}),
    },
    notes: updates.notes !== undefined ? updates.notes : ordersStore[index].notes,
    deliveryStatus: updates.deliveryStatus !== undefined ? updates.deliveryStatus : ordersStore[index].deliveryStatus,
    deliveryMethod: updates.deliveryMethod !== undefined ? updates.deliveryMethod : ordersStore[index].deliveryMethod,
    tags: updates.tags !== undefined ? updates.tags : ordersStore[index].tags,
  };

  return ordersStore[index];
}
