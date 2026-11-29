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
  items: OrderItem[];
  subtotal: number;
  discount: number;
  discountCode?: string;
  shipping: number;
  total: number;
  notes?: string;
}

// Initial realistic store order seed data matching Shopify analytics metrics
const INITIAL_ORDERS: StoreOrder[] = [
  {
    id: "LIM-ORD-984210",
    orderNumber: 1093,
    createdAt: new Date(Date.now() - 1000 * 60 * 25).toISOString(), // 25 mins ago
    customer: {
      firstName: "Aarav",
      lastName: "Sharma",
      email: "aarav.sharma92@gmail.com",
      phone: "+91 98201 44521",
    },
    delivery: {
      country: "India",
      address: "Flat 402, Royal Palms, Golf Course Extension Rd",
      apartment: "Tower B",
      city: "Gurgaon",
      state: "Haryana",
      pinCode: "122018",
    },
    payment: {
      method: "razorpay",
      status: "Paid",
      transactionId: "pay_Rzp94810294",
    },
    fulfillment: {
      status: "Unfulfilled",
    },
    items: [
      {
        id: "monitor-backlight-27-inch",
        productId: "monitor-backlight",
        title: "LightinMotion Monitor Backlight",
        variantId: "27-inch",
        variantName: '27" Monitor (Flat/Curved)',
        price: 1599,
        image: "/products/monitor-backlight/main.png",
        quantity: 1,
      },
      {
        id: "bar-lights-pair",
        productId: "bar-lights",
        title: "Monitor Bar Lights",
        variantId: "pair",
        variantName: "Twin Desktop Towers (Pair)",
        price: 1999,
        image: "/products/bar-lights/main.png",
        quantity: 1,
      },
    ],
    subtotal: 3598,
    discount: 360,
    discountCode: "LIGHT10",
    shipping: 0,
    total: 3238,
  },
  {
    id: "LIM-ORD-984209",
    orderNumber: 1092,
    createdAt: new Date(Date.now() - 1000 * 60 * 110).toISOString(), // ~2 hours ago
    customer: {
      firstName: "Priya",
      lastName: "Nair",
      email: "priya.nair.design@outlook.com",
      phone: "+91 98450 12894",
    },
    delivery: {
      country: "India",
      address: "14/2, 5th Cross, Indiranagar",
      apartment: "Greenview Heights",
      city: "Bengaluru",
      state: "Karnataka",
      pinCode: "560038",
    },
    payment: {
      method: "razorpay",
      status: "Paid",
      transactionId: "pay_Rzp94781920",
    },
    fulfillment: {
      status: "Unfulfilled",
    },
    items: [
      {
        id: "tv-backlight-55-inch",
        productId: "tv-backlight",
        title: "TV Backlight HDMI Sync",
        variantId: "55-inch",
        variantName: '55" OLED/QLED TV Kit',
        price: 2499,
        image: "/products/tv-backlight/main.png",
        quantity: 1,
      },
    ],
    subtotal: 2499,
    discount: 0,
    shipping: 0,
    total: 2499,
  },
  {
    id: "LIM-ORD-984208",
    orderNumber: 1091,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString(), // 5 hours ago
    customer: {
      firstName: "Rohan",
      lastName: "Mehta",
      email: "rohan.mehta.gaming@gmail.com",
      phone: "+91 99204 88319",
    },
    delivery: {
      country: "India",
      address: "B-204, Sea Breeze Towers, Bandra West",
      apartment: "Wing B",
      city: "Mumbai",
      state: "Maharashtra",
      pinCode: "400050",
    },
    payment: {
      method: "cod",
      status: "Pending",
    },
    fulfillment: {
      status: "Unfulfilled",
    },
    items: [
      {
        id: "monitor-backlight-34-inch",
        productId: "monitor-backlight",
        title: "LightinMotion Monitor Backlight",
        variantId: "34-inch",
        variantName: '34" Ultrawide Curved',
        price: 1999,
        image: "/products/monitor-backlight/main.png",
        quantity: 1,
      },
    ],
    subtotal: 1999,
    discount: 200,
    discountCode: "DIWALI10",
    shipping: 0,
    total: 1799,
  },
  {
    id: "LIM-ORD-984207",
    orderNumber: 1090,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 14).toISOString(), // Yesterday
    customer: {
      firstName: "Dev",
      lastName: "Singhal",
      email: "singhal.dev@gmail.com",
      phone: "+91 98112 34901",
    },
    delivery: {
      country: "India",
      address: "House 54, Sector 15A",
      city: "Noida",
      state: "Uttar Pradesh",
      pinCode: "201301",
    },
    payment: {
      method: "razorpay",
      status: "Paid",
      transactionId: "pay_Rzp94671822",
    },
    fulfillment: {
      status: "Fulfilled",
      carrier: "BlueDart Express",
      trackingNumber: "BLD-94810295",
      fulfilledAt: new Date(Date.now() - 1000 * 60 * 60 * 8).toISOString(),
    },
    items: [
      {
        id: "lamp-lights-standard",
        productId: "lamp-lights",
        title: "LightinMotion Lamp Light",
        variantId: "standard",
        variantName: "Standard Ambient Column",
        price: 1499,
        image: "/products/lamp-lights/main.png",
        quantity: 2,
      },
    ],
    subtotal: 2998,
    discount: 0,
    shipping: 0,
    total: 2998,
  },
  {
    id: "LIM-ORD-984206",
    orderNumber: 1089,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
    customer: {
      firstName: "Sneha",
      lastName: "Reddy",
      email: "sneha.reddy.tech@gmail.com",
      phone: "+91 97014 55219",
    },
    delivery: {
      country: "India",
      address: "Plot 89, Jubilee Hills Road No. 36",
      apartment: "Villa 4",
      city: "Hyderabad",
      state: "Telangana",
      pinCode: "500033",
    },
    payment: {
      method: "razorpay",
      status: "Paid",
      transactionId: "pay_Rzp94562019",
    },
    fulfillment: {
      status: "In Transit",
      carrier: "Delhivery Surface",
      trackingNumber: "DLV-8829104",
      fulfilledAt: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(),
    },
    items: [
      {
        id: "tv-backlight-65-inch",
        productId: "tv-backlight",
        title: "TV Backlight HDMI Sync",
        variantId: "65-inch",
        variantName: '65" OLED/Cinema Display Kit',
        price: 2799,
        image: "/products/tv-backlight/main.png",
        quantity: 1,
      },
      {
        id: "bar-lights-pair",
        productId: "bar-lights",
        title: "Monitor Bar Lights",
        variantId: "pair",
        variantName: "Twin Desktop Towers (Pair)",
        price: 1999,
        image: "/products/bar-lights/main.png",
        quantity: 1,
      },
    ],
    subtotal: 4798,
    discount: 480,
    discountCode: "WELCOME10",
    shipping: 0,
    total: 4318,
  },
  {
    id: "LIM-ORD-984205",
    orderNumber: 1088,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
    customer: {
      firstName: "Vikram",
      lastName: "Deshmukh",
      email: "vikram.d.pune@yahoo.com",
      phone: "+91 98230 77142",
    },
    delivery: {
      country: "India",
      address: "Flat 12, Prathamesh Vihar, Kothrud",
      city: "Pune",
      state: "Maharashtra",
      pinCode: "411038",
    },
    payment: {
      method: "cod",
      status: "Paid",
    },
    fulfillment: {
      status: "Delivered",
      carrier: "BlueDart Express",
      trackingNumber: "BLD-94710182",
      fulfilledAt: new Date(Date.now() - 1000 * 60 * 60 * 36).toISOString(),
    },
    items: [
      {
        id: "monitor-backlight-24-inch",
        productId: "monitor-backlight",
        title: "LightinMotion Monitor Backlight",
        variantId: "24-inch",
        variantName: '24" Esports Monitor',
        price: 1499,
        image: "/products/monitor-backlight/main.png",
        quantity: 1,
      },
    ],
    subtotal: 1499,
    discount: 0,
    shipping: 0,
    total: 1499,
  },
  {
    id: "LIM-ORD-984204",
    orderNumber: 1087,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
    customer: {
      firstName: "Kavita",
      lastName: "Chatterjee",
      email: "kavita.c@kolkata.net",
      phone: "+91 98310 99420",
    },
    delivery: {
      country: "India",
      address: "88/1A Rashbehari Avenue",
      apartment: "Floor 3",
      city: "Kolkata",
      state: "West Bengal",
      pinCode: "700026",
    },
    payment: {
      method: "razorpay",
      status: "Paid",
      transactionId: "pay_Rzp94318290",
    },
    fulfillment: {
      status: "Delivered",
      carrier: "Delhivery Air",
      trackingNumber: "DLV-8819021",
      fulfilledAt: new Date(Date.now() - 1000 * 60 * 60 * 60).toISOString(),
    },
    items: [
      {
        id: "cloudlights-standard",
        productId: "cloudlights",
        title: "Cloud Lights Ambience",
        variantId: "standard",
        variantName: "Ceiling Storm Cloud Kit",
        price: 2999,
        image: "/products/cloudlights/main.png",
        quantity: 1,
      },
    ],
    subtotal: 2999,
    discount: 300,
    discountCode: "LIGHT10",
    shipping: 0,
    total: 2699,
  },
];

// In-memory store persistent across server invocations in the Node process
let ordersStore: StoreOrder[] = [...INITIAL_ORDERS];

export function getOrders(): StoreOrder[] {
  return ordersStore;
}

export function addOrder(newOrder: Omit<StoreOrder, "orderNumber">): StoreOrder {
  const nextOrderNumber = (ordersStore[0]?.orderNumber || 1093) + 1;
  const order: StoreOrder = {
    ...newOrder,
    orderNumber: nextOrderNumber,
  };
  ordersStore = [order, ...ordersStore];
  return order;
}

export function updateOrderStatus(
  orderId: string,
  updates: Partial<Pick<StoreOrder, "payment" | "fulfillment" | "notes">>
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
  };

  return ordersStore[index];
}
