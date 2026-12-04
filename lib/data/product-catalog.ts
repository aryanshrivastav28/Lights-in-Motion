export interface ProductVariant {
  id: string;
  name: string;
  priceInINR: number;
  compareAtPriceInINR?: number;
  sku?: string;
  available?: number;
}

export interface ReviewMedia {
  id: string;
  type: "image" | "video";
  url: string;
  name?: string;
}

export interface ReviewItem {
  id: string;
  author: string;
  rating: number; // 1-5
  date: string;
  title: string;
  comment: string;
  verified: boolean;
  helpfulCount: number;
  media?: ReviewMedia[];
}

export interface DetailedProduct {
  id: string;
  slug: string;
  title: string;
  titleKey: string;
  headline: string;
  introduction: string;
  experienceTitle: string;
  experienceContent: string[];
  keyFeatures: string[];
  perfectFor: string[];
  specs: {
    label: string;
    value: string;
  }[];
  whatsInTheBox: string[];
  tagline: string;
  category: "TV Sync Set" | "Monitor Sync Set" | "LIGHTINMOTION Collection";
  badge: "BEST SELLING" | "SALE" | "NEW ARRIVAL";
  basePriceInINR: number;
  compareAtPriceInINR: number;
  variants: ProductVariant[];
  images: string[];
  video?: string;
  shortDescription: string;
  fullDescription: string[];
  features: string[];
  shippingInfo: string[];
  defaultReviews: ReviewItem[];
}

export const PRODUCT_CATALOG: Record<string, DetailedProduct> = {
  "cloudlights": {
    id: "cloudlights",
    slug: "cloudlights",
    title: "LightinMotion Cloud Lights",
    titleKey: "cloudLightsTitle",
    headline: "Transform Your Ceiling Into a Dreamy Ambient Experience",
    introduction:
      "Bring a unique atmospheric glow to your room with LightinMotion Cloud Lights. Designed to create a soft, immersive cloud-like effect, these lights turn ordinary spaces into a visually stunning environment. Perfect for bedrooms, gaming setups, studios, streaming spaces, and room makeovers, Cloud Lights add depth and character without overwhelming the space.",
    experienceTitle: "Create Your Own Atmosphere",
    experienceContent: [
      "Choose the perfect lighting mood for your space — from relaxing ambient tones to vibrant RGB colors for gaming, parties, and content creation.",
      "The soft diffused lighting creates a beautiful glow that works as both decorative lighting and ambient room illumination.",
    ],
    perfectFor: [
      "🎮 Gaming Rooms",
      "🛏️ Bedrooms",
      "🎥 Streaming & Content Creation",
      "🎵 Music & Entertainment Spaces",
      "🏠 Room Makeovers",
      "✨ Aesthetic Setups",
    ],
    keyFeatures: [
      "🌈 Dynamic RGB ambient lighting",
      "☁️ Soft, diffused cloud-style illumination",
      "🎮 Perfect for gaming setups",
      "🎥 Great for photos & videos",
      "💡 Creates immersive room ambience",
      "🛠️ Designed for easy installation",
    ],
    specs: [
      { label: "Material", value: "Fire-Retardant 3D Synthetic Fiber Cloud Matrix" },
      { label: "Lighting Type", value: "High-Density Addressable 5050 RGB LED" },
      { label: "Color Range", value: "16.8 Million Colors + Dynamic Storm Modes" },
      { label: "Connectivity", value: "Bluetooth 5.0 + 2.4GHz RF Remote Control" },
      { label: "Power Supply", value: "12V 2A Safe Low Voltage DC Adapter (Included)" },
      { label: "Lifespan", value: "50,000+ Operating Hours" },
    ],
    whatsInTheBox: [
      "LightinMotion Cloud Shell Structure",
      "Integrated Addressable RGB LED Strip Matrix",
      "12V DC Low-Voltage Power Adapter",
      "Wireless RF Multi-Function Remote",
      "Ceiling Mount Hooks & Heavy-Duty Adhesive Pads",
      "Setup & Quickstart Installation Manual",
    ],
    tagline: "Turn your ceiling into an atmosphere.",
    category: "LIGHTINMOTION Collection",
    badge: "SALE",
    basePriceInINR: 2200.0,
    compareAtPriceInINR: 2999.0,
    variants: [
      {
        id: "1kg-cloud",
        name: "1kg Cloud with Lights",
        priceInINR: 2200.0,
        compareAtPriceInINR: 2999.0,
        available: 100,
      },
      {
        id: "1.5kg-cloud",
        name: "1.5kg cloud with strips light",
        priceInINR: 2400.0,
        compareAtPriceInINR: 3199.0,
        available: 99,
      },
    ],
    images: [
      "/products/cloudlights/main.jpg",
    ],
    video: "/products/cloudlights/videos/main.mp4",
    shortDescription:
      "Transform your ceiling into a dreamy ambient experience with soft, immersive cloud-like diffusion.",
    fullDescription: [
      "Bring a unique atmospheric glow to your room with LightinMotion Cloud Lights. Designed to create a soft, immersive cloud-like effect, these lights turn ordinary spaces into a visually stunning environment.",
      "Perfect for bedrooms, gaming setups, studios, streaming spaces, and room makeovers, Cloud Lights add depth and character without overwhelming the space.",
    ],
    features: [
      "Dynamic RGB ambient lighting",
      "Soft, diffused cloud-style illumination",
      "Perfect for gaming setups & streaming",
      "Acoustic music sync with dynamic storm lightning",
    ],
    shippingInfo: [
      "Free express doorstep delivery across India (2 - 4 business days)",
      "Real-time SMS and WhatsApp parcel tracking",
      "7-Day replacement guarantee for transit defects",
      "6-Month exchange warranty & free lifetime app support",
    ],
    defaultReviews: [],
  },

  "custom-strip-light": {
    id: "custom-strip-light",
    slug: "custom-strip-light",
    title: "LightinMotion Custom Sync Lights",
    titleKey: "customSyncTitle",
    headline: "Your Lighting. Your Rules.",
    introduction:
      "Take complete control of your lighting with LightinMotion Custom Sync Lights — a flexible RGB lighting solution designed for custom installations and creative setups. Whether you want lighting around your desk, bed, shelves, walls, cabinets, or an entire room, Custom Sync Lights let you create a setup that matches your space and your style.",
    experienceTitle: "Built for Custom Setups",
    experienceContent: [
      "Unlike fixed-size lighting products, Custom Sync Lights are designed to adapt to your requirements.",
      "Create unique lighting layouts, accent specific areas, or build a complete RGB environment tailored to your architectural lines.",
    ],
    perfectFor: [
      "🖥️ Desks",
      "🛏️ Beds",
      "📚 Shelves",
      "🧱 Walls",
      "🗄️ Cabinets",
      "🎮 Gaming Rooms",
      "🎙️ Studios",
      "🛠️ Custom Projects",
    ],
    keyFeatures: [
      "🌈 Addressable RGB lighting",
      "🎨 Customizable lighting layouts",
      "⚡ Smooth dynamic effects",
      "📱 Smart control options",
      "🎮 Perfect for gaming setups",
      "🏠 Ideal for room & furniture lighting",
      "🔧 Flexible installation",
    ],
    specs: [
      { label: "Length Options", value: "1M to 10M Custom Formats" },
      { label: "Diffuser Casing", value: "UV-Resistant Flexible Food-Grade Silicone" },
      { label: "Waterproof Rating", value: "IP67 Dust & Water Resistant" },
      { label: "LED Density", value: "96 Addressable LEDs / meter" },
      { label: "Operating Voltage", value: "12V DC Low Voltage" },
      { label: "Control Protocol", value: "Wi-Fi + Bluetooth App & RF Remote" },
    ],
    whatsInTheBox: [
      "Flexible Silicone Neon LED Strip",
      "Smart Wi-Fi / Bluetooth Controller Unit",
      "12V DC Power Adapter",
      "Heavy-Duty Mounting Clips with Screws & 3M Tape",
      "User & Installation Manual",
    ],
    tagline: "If you can imagine the setup, you can light it.",
    category: "LIGHTINMOTION Collection",
    badge: "SALE",
    basePriceInINR: 1200.0,
    compareAtPriceInINR: 1599.0,
    variants: [
      {
        id: "1m-kit",
        name: "1 Meter",
        sku: "CSL-1M",
        priceInINR: 1200.0,
        compareAtPriceInINR: 1599.0,
      },
      {
        id: "1-5m-kit",
        name: "1.5 Meter",
        sku: "CSL-1.5M",
        priceInINR: 1450.0,
        compareAtPriceInINR: 1899.0,
      },
      {
        id: "2m-kit",
        name: "2 Meters",
        sku: "CSL-2M",
        priceInINR: 1750.0,
        compareAtPriceInINR: 2299.0,
      },
      {
        id: "3m-kit",
        name: "3 Meters",
        sku: "CSL-3M",
        priceInINR: 2300.0,
        compareAtPriceInINR: 2899.0,
      },
      {
        id: "4m-kit",
        name: "4 Meters",
        sku: "CSL-4M",
        priceInINR: 2850.0,
        compareAtPriceInINR: 3499.0,
      },
      {
        id: "5m-kit",
        name: "5 Meters",
        sku: "CSL-5M",
        priceInINR: 3400.0,
        compareAtPriceInINR: 4199.0,
      },
      {
        id: "6m-kit",
        name: "6 Meters",
        sku: "CSL-6M",
        priceInINR: 3950.0,
        compareAtPriceInINR: 4799.0,
      },
      {
        id: "7m-kit",
        name: "7 Meters",
        sku: "CSL-7M",
        priceInINR: 4500.0,
        compareAtPriceInINR: 5499.0,
      },
      {
        id: "8m-kit",
        name: "8 Meters",
        sku: "CSL-8M",
        priceInINR: 5050.0,
        compareAtPriceInINR: 6099.0,
      },
      {
        id: "9m-kit",
        name: "9 Meters",
        sku: "CSL-9M",
        priceInINR: 5600.0,
        compareAtPriceInINR: 6799.0,
      },
      {
        id: "10m-kit",
        name: "10 Meters",
        sku: "CSL-10M",
        priceInINR: 6150.0,
        compareAtPriceInINR: 7399.0,
      },
    ],
    images: [
      "/products/custom-strip-light/main.png",
    ],
    video: "/products/tv-backlight/videos/main.mp4",
    shortDescription:
      "A flexible addressable RGB lighting solution designed for custom installations and creative setups.",
    fullDescription: [
      "Take complete control of your lighting with LightinMotion Custom Sync Lights — a flexible RGB lighting solution designed for custom installations and creative setups.",
      "Whether you want lighting around your desk, bed, shelves, walls, cabinets, or an entire room, Custom Sync Lights let you create a setup that matches your space and your style.",
    ],
    features: [
      "Addressable RGB lighting",
      "Customizable lighting layouts",
      "Smooth dynamic effects & smart control",
      "Flexible silicone installation",
    ],
    shippingInfo: [
      "Free express doorstep delivery across India (2 - 4 business days)",
      "7-Day replacement guarantee",
      "6-Month exchange warranty & free lifetime app support",
    ],
    defaultReviews: [],
  },

  "lamp-lights": {
    id: "lamp-lights",
    slug: "lamp-lights",
    title: "LightinMotion Lamp Light",
    titleKey: "lampLightTitle",
    headline: "A Modern Lamp. A Complete Lighting Experience.",
    introduction:
      "Upgrade your setup with the LightinMotion Lamp Light — a modern ambient lighting solution designed to add depth, color, and personality to your room. Its sleek vertical design makes it perfect for placing beside your desk, TV, gaming setup, bed, or entertainment area.",
    experienceTitle: "Designed to Complement Your Setup",
    experienceContent: [
      "Use it as a subtle ambient light while working, a vibrant RGB accent while gaming, or a cinematic background light while watching movies.",
      "The Lamp Light helps create a more immersive environment without taking up unnecessary space.",
    ],
    perfectFor: [
      "🎮 Gaming",
      "🛏️ Bedrooms",
      "🖥️ Desks",
      "🛋️ Living Rooms",
      "🎥 Streaming",
      "🎙️ Studios",
    ],
    keyFeatures: [
      "🌈 Vibrant RGB illumination",
      "💡 Soft ambient light distribution",
      "🎮 Perfect for gaming setups",
      "🎬 Ideal for movies & entertainment",
      "🖥️ Complements desks and monitors",
      "🏠 Modern minimalist design",
      "📱 Smart lighting control",
    ],
    specs: [
      { label: "Height", value: "140 cm (55 inches)" },
      { label: "Chassis Material", value: "Aerospace Matte Black Aluminum Alloy" },
      { label: "Diffuser", value: "360-Degree Frosted Optical PC" },
      { label: "Control Methods", value: "Smartphone App + RF Wireless Remote" },
      { label: "Sound Sync", value: "Acoustic Sensor Microphone Built-In" },
      { label: "Power Input", value: "100V - 240V AC to 24W Low Voltage DC" },
    ],
    whatsInTheBox: [
      "LightinMotion Modular Aluminum Tower Sections",
      "Heavy-Duty Metal Triangular Corner Base Plate",
      "Wireless RF Remote Controller",
      "UL-Certified Power Adapter (100V - 240V)",
      "Assembly Screws & Hex Key",
      "User Manual",
    ],
    tagline: "Light up the space. Set the mood.",
    category: "LIGHTINMOTION Collection",
    badge: "SALE",
    basePriceInINR: 2099.0,
    compareAtPriceInINR: 2699.0,
    variants: [
      {
        id: "single-lamp",
        name: "Lamp Light",
        priceInINR: 2099.0,
        compareAtPriceInINR: 2699.0,
      },
    ],
    images: [
      "/products/lamp-lights/main.png",
    ],
    video: "/products/bar-lights/videos/main.mp4",
    shortDescription:
      "A modern ambient lighting solution designed to add depth, color, and personality to your room.",
    fullDescription: [
      "Upgrade your setup with the LightinMotion Lamp Light — a modern ambient lighting solution designed to add depth, color, and personality to your room.",
      "Its sleek vertical design makes it perfect for placing beside your desk, TV, gaming setup, bed, or entertainment area.",
    ],
    features: [
      "Vibrant RGB illumination with 300+ flow animations",
      "Soft ambient light distribution with zero glare",
      "Acoustic music sync sensor",
      "Modern minimalist matte aluminum tower",
    ],
    shippingInfo: [
      "Free express doorstep delivery across India (2 - 4 business days)",
      "7-Day replacement guarantee",
      "6-Month exchange warranty & free lifetime app support",
    ],
    defaultReviews: [],
  },

  "monitor-backlight": {
    id: "monitor-backlight",
    slug: "monitor-backlight",
    title: "LightinMotion Monitor Backlight",
    titleKey: "monitorBacklightTitle",
    headline: "Go Beyond Your Screen.",
    introduction:
      "Transform your monitor into a more immersive visual experience with the LightinMotion Monitor Backlight. Designed to illuminate the wall behind your monitor, it creates a soft ambient glow that extends your setup beyond the edges of the screen.",
    experienceTitle: "Designed for Gamers & Creators",
    experienceContent: [
      "Whether you're gaming, editing, working, or watching content, the backlight adds depth to your setup while creating a more visually comfortable environment.",
      "With dynamic RGB effects and screen synchronization, your lighting can react to what's happening on your display.",
    ],
    perfectFor: [
      "🎮 Gaming",
      "🎥 Streaming",
      "💻 Workstations",
      "🎨 Content Creation",
      "🎬 Movie Setups",
    ],
    keyFeatures: [
      "🌈 Addressable RGB LEDs",
      "⚡ Real-time screen synchronization",
      "🎮 Designed for gaming",
      "🖥️ Creates immersive monitor ambience",
      "📱 App-based control",
      "🔧 Easy installation",
      "💡 Smooth & vibrant light diffusion",
      "🎨 Multiple lighting effects",
    ],
    specs: [
      { label: "Monitor Sizes", value: "24-27\" Standard & 32-34\" Ultrawide" },
      { label: "Sync Refresh Rate", value: "Up to 240Hz zero-drop screen capture" },
      { label: "Latency", value: "< 5 ms Imperceptible" },
      { label: "Connection", value: "USB direct data + 5V/12V DC power" },
      { label: "Operating System", value: "Windows 10/11 & macOS 12+" },
      { label: "LED Type", value: "Addressable WS2812B RGB LEDs" },
    ],
    whatsInTheBox: [
      "3-Sided / 4-Sided Monitor RGB LED Strip",
      "Hardware Controller Unit with USB interface",
      "USB Data Cable & Dedicated Power Adapter",
      "3M Non-Damaging Mounting Clips",
      "Quick Setup Card & Calibration Guide",
    ],
    tagline: "Your monitor is only the beginning.",
    category: "Monitor Sync Set",
    badge: "SALE",
    basePriceInINR: 1599.0,
    compareAtPriceInINR: 1999.0,
    variants: [
      {
        id: "21-5-inch",
        name: "21.5\" Monitor",
        sku: "LIM-MB-15",
        priceInINR: 1599.0,
        compareAtPriceInINR: 1999.0,
        available: 47,
      },
      {
        id: "24-inch",
        name: "24\" Monitor",
        sku: "LIM-MB-24",
        priceInINR: 1699.0,
        compareAtPriceInINR: 2099.0,
        available: 32,
      },
      {
        id: "27-inch",
        name: "27\" Monitor",
        sku: "LIM-MB-27",
        priceInINR: 1799.0,
        compareAtPriceInINR: 2199.0,
        available: 25,
      },
      {
        id: "32-inch",
        name: "32\" Monitor",
        sku: "LIM-MB-32",
        priceInINR: 1999.0,
        compareAtPriceInINR: 2399.0,
        available: 35,
      },
      {
        id: "34-inch",
        name: "34\" Monitor",
        sku: "LIM-MB-34",
        priceInINR: 2199.0,
        compareAtPriceInINR: 2599.0,
        available: 40,
      },
      {
        id: "49-inch",
        name: "49\" Monitor",
        sku: "LIM-MB-49",
        priceInINR: 2299.0,
        compareAtPriceInINR: 2799.0,
        available: 99,
      },
    ],
    images: [
      "/products/monitor-backlight/main.png",
    ],
    video: "/products/monitor-backlight/videos/main.mp4",
    shortDescription:
      "Illuminates the wall behind your monitor with soft ambient glow that extends your setup beyond the screen edges.",
    fullDescription: [
      "Transform your monitor into a more immersive visual experience with the LightinMotion Monitor Backlight.",
      "Designed to illuminate the wall behind your monitor, it creates a soft ambient glow that extends your setup beyond the edges of the screen.",
    ],
    features: [
      "Addressable RGB LEDs with sub-millisecond sync",
      "Zero FPS drop background desktop sync app",
      "Fits flat and curved displays with corner links",
    ],
    shippingInfo: [
      "Free express doorstep delivery across India (2 - 4 business days)",
      "7-Day replacement guarantee",
      "6-Month exchange warranty & free lifetime app support",
    ],
    defaultReviews: [],
  },

  "bar-lights": {
    id: "bar-lights",
    slug: "bar-lights",
    title: "LightinMotion Monitor Bar Lights",
    titleKey: "monitorBarTitle",
    headline: "Light Your Setup From Every Angle.",
    introduction:
      "Add powerful ambient lighting to your gaming or workstation setup with LightinMotion Monitor Bar Lights. Designed to sit alongside your monitor, these vertical light bars create a wider lighting effect around your display while adding a premium gaming aesthetic to your desk.",
    experienceTitle: "Dynamic Lighting. Immersive Setup.",
    experienceContent: [
      "Use the light bars independently for ambient room lighting or pair them with your other LightinMotion products to create a synchronized lighting environment.",
      "From subtle ambient lighting to vibrant RGB effects, customize the atmosphere to match your setup.",
    ],
    perfectFor: [
      "🖥️ Gaming Desks",
      "🖥️🖥️ Dual Monitor Setups",
      "🎥 Streaming",
      "🎨 Content Creation",
      "💼 Workstations",
    ],
    keyFeatures: [
      "🌈 Vibrant RGB lighting",
      "🎮 Gaming-focused design",
      "⚡ Dynamic lighting effects",
      "🖥️ Designed for monitor setups",
      "💡 Wide ambient light projection",
      "📱 Smart lighting control",
      "🎨 Multiple colors & effects",
      "🔧 Easy setup",
    ],
    specs: [
      { label: "Configuration", value: "Single Screen Bar or Dual Screen Set" },
      { label: "Chassis Material", value: "Anodized Aerospace Aluminum Alloy + ABS" },
      { label: "Color Temperature", value: "2700K - 6500K Stepless Dimming" },
      { label: "Color Rendering Index", value: "Ra ≥ 95 (True Color Accuracy)" },
      { label: "Power Input", value: "USB Type-C (5V / 2A)" },
      { label: "Dimensions", value: "450mm x 22mm x 22mm" },
    ],
    whatsInTheBox: [
      "LightinMotion Dual-Source Monitor Light Bar(s)",
      "Precision Weighted Counterweight Clamp",
      "USB Type-C Braided Power Cable (1.8m)",
      "Wireless Touch/Rotary Desktop Controller",
      "User Manual",
    ],
    tagline: "Make your setup impossible to ignore.",
    category: "Monitor Sync Set",
    badge: "SALE",
    basePriceInINR: 2199.0,
    compareAtPriceInINR: 2699.0,
    variants: [
      {
        id: "bar-light",
        name: "Bar Light",
        sku: "LIM-BL-01",
        priceInINR: 2199.0,
        compareAtPriceInINR: 2699.0,
        available: 97,
      },
    ],
    images: [
      "/products/bar-lights/main.png",
    ],
    video: "/products/bar-lights/videos/main.mp4",
    shortDescription:
      "Vertical dual light bars creating a wider lighting effect around your display with a premium aesthetic.",
    fullDescription: [
      "Add powerful ambient lighting to your gaming or workstation setup with LightinMotion Monitor Bar Lights.",
      "Designed to sit alongside your monitor, these vertical light bars create a wider lighting effect around your display while adding a premium gaming aesthetic to your desk.",
    ],
    features: [
      "Asymmetric optical design guarantees zero screen reflection",
      "Dual illumination: front task lighting + rear ambient RGB",
      "Wireless desktop rotary control dial for seamless brightness adjustment",
    ],
    shippingInfo: [
      "Free express doorstep delivery across India (2 - 4 business days)",
      "7-Day replacement guarantee",
      "6-Month exchange warranty & free lifetime app support",
    ],
    defaultReviews: [],
  },

  "tv-backlight": {
    id: "tv-backlight",
    slug: "tv-backlight",
    title: "LightinMotion TV Backlight",
    titleKey: "tvBacklightTitle",
    headline: "Transform Your Android TV Into a Cinema Wall — With Free All-OTT Access",
    introduction:
      "Turn your living room into an effortless cinema with the LightinMotion TV Backlight — engineered exclusively for Android TVs running the LIGHTINMOTION App. Your TV's own apps light up your wall in real time, and we even include a complimentary all-in-one streaming app with all your favorite OTT content at zero extra cost.",
    experienceTitle: "Real-Time Screen Synchronization (Android TV Edition)",
    experienceContent: [
      "LightinMotion captures the live colors right from your Android TV screen and extends them onto your wall in real time — syncing seamlessly with your TV's built-in apps like YouTube, NetMirror, and every supported Android TV app without needing any camera or bulky HDMI box.",
      "Bonus Included — Free All-OTT Streaming Experience: Standard DRM-protected OTT apps restrict screen recording at the system level, so they cannot be captured directly. That's why every LIGHTINMOTION customer receives access to our bonus companion streaming app featuring all popular OTT platforms completely free — unlocking full-screen reactive ambient cinema on movie nights!",
      "Important Compatibility Note: The LIGHTINMOTION App works exclusively on Android TVs and syncs content playing inside your TV's own built-in apps. External HDMI input devices (such as consoles, set-top boxes, or external HDMI players) do not sync through the Android TV app — everything you play natively on your Android TV comes alive!",
    ],
    perfectFor: [
      "📺 Android TV Owners (App Sync Supported Exclusively on Android TV)",
      "🎬 All-OTT Cinema & Movie Nights (Complimentary App Included)",
      "▶️ YouTube, NetMirror & Built-In TV Apps",
      "🏠 Immersive Living Room & Bedroom Setups",
      "📏 32\" to 85\" Android Smart Televisions",
    ],
    keyFeatures: [
      "📺 Supported exclusively on Android TV (LIGHTINMOTION App)",
      "🎁 Includes bonus app with all OTT platforms free",
      "⚡ Instant sync for built-in TV apps (YouTube, NetMirror & more)",
      "🌈 60 addressable RGB LEDs per meter",
      "ℹ️ Note: DRM-locked apps & external HDMI devices not supported",
      "🔥 Smart black-bar cinema detection",
      "🎨 Dynamic full-color RGB presets & Music modes",
      "🔧 Heavy-duty 3M adhesive + corner clips",
    ],
    specs: [
      { label: "LED Density", value: "60 Addressable RGB LEDs/m" },
      { label: "Sync Latency", value: "<15 ms" },
      { label: "Platform Support", value: "Android TV Only (Native Apps)" },
      { label: "App Compatibility", value: "Built-in TV Apps + Free All-OTT Bonus App" },
      { label: "Limitations", value: "No DRM Screen-Record / No External HDMI Input" },
      { label: "Size Options", value: "32\" to 85\" Android TVs" },
    ],
    whatsInTheBox: [
      "Pre-Measured RGB LED TV Strip",
      "LightinMotion Immersion Sync Controller",
      "12V Power Adapter",
      "Cable Management Clips",
      "Flexible Corner Connectors",
      "Installation Manual",
      "Calibration Guide",
    ],
    tagline: "Watch. Play. Feel the difference.",
    category: "TV Sync Set",
    badge: "BEST SELLING",
    basePriceInINR: 1899.0,
    compareAtPriceInINR: 2399.0,
    variants: [
      {
        id: "32-inch-tv",
        name: "32\" TV",
        sku: "LIM-TV-32",
        priceInINR: 1899.0,
        compareAtPriceInINR: 2399.0,
      },
      {
        id: "43-inch-tv",
        name: "43\" TV",
        sku: "LIM-TV-43",
        priceInINR: 1999.0,
        compareAtPriceInINR: 2499.0,
      },
      {
        id: "50-inch-tv",
        name: "50\" TV",
        sku: "LIM-TV-50",
        priceInINR: 2199.0,
        compareAtPriceInINR: 2699.0,
      },
      {
        id: "55-inch-tv",
        name: "55\" TV",
        sku: "LIM-TV-55",
        priceInINR: 2299.0,
        compareAtPriceInINR: 2799.0,
      },
      {
        id: "65-inch-tv",
        name: "65\" TV",
        sku: "LIM-TV-65",
        priceInINR: 2499.0,
        compareAtPriceInINR: 2999.0,
      },
      {
        id: "75-inch-tv",
        name: "75\" TV",
        sku: "LIM-TV-75",
        priceInINR: 2699.0,
        compareAtPriceInINR: 3299.0,
      },
    ],
    images: [
      "/products/tv-backlight/main.png",
    ],
    video: "/products/tv-backlight/videos/main.mp4",
    shortDescription:
      "A smart RGB ambient lighting system that reacts dynamically to the content on your screen.",
    fullDescription: [
      "Take your movies, gaming, and streaming to the next level with the LightinMotion TV Backlight — a smart RGB ambient lighting system that reacts dynamically to the content on your screen.",
      "Designed to extend the colors of your display onto the wall behind your TV, it creates a wider and more immersive visual experience.",
    ],
    features: [
      "Ultra-low-latency real-time screen color reproduction",
      "60 addressable RGB LEDs per meter",
      "Zero black bar bleed algorithm",
      "Compatible with PS5, Xbox, Switch, and 4K HDR displays",
    ],
    shippingInfo: [
      "Free express doorstep delivery across India (2 - 4 business days)",
      "7-Day replacement guarantee",
      "6-Month exchange warranty & free lifetime app support",
    ],
    defaultReviews: [],
  },

  "sync-box": {
    id: "sync-box",
    slug: "sync-box",
    title: "LightinMotion HDMI 2.1 Sync Box Hub",
    titleKey: "syncBoxTitle",
    headline: "Zero-Latency Ultra-HD Screen Immersion For Any HDMI Display",
    introduction:
      "Bridge your home entertainment and ambient lighting with the LightinMotion HDMI 2.1 Sync Box Hub. Supporting 4K@120Hz and 8K@60Hz with VRR, ALLM, and HDR10+ passthrough, it translates on-screen action into synchronized ambient illumination across all your LightinMotion lightstrips and bars with zero lag.",
    experienceTitle: "Next-Generation HDMI 2.1 Immersion",
    experienceContent: [
      "Plug in your PS5, Xbox Series X, Apple TV 4K, or high-end PC rig and let the hardware sync processor illuminate your entire room in real-time.",
      "Multi-port auto-switching intelligently activates your ambient lighting system as soon as your console or streaming player wakes up.",
    ],
    perfectFor: [
      "🎮 PS5 & Xbox Series X / S",
      "🖥️ 4K 144Hz & 120Hz Gaming Monitors",
      "🎬 Apple TV 4K & Fire TV Cube",
      "🍿 8K & 4K OLED / Mini-LED Home Theaters",
      "🎧 Low Latency Competitive Setups",
    ],
    keyFeatures: [
      "⚡ Ultra-low latency < 3ms hardware sync",
      "📺 HDMI 2.1: 4K@120Hz, 8K@60Hz, VRR & ALLM",
      "🌈 Syncs with up to 10 LightinMotion devices",
      "🎮 4 HDMI In / 1 HDMI Out with auto-switching",
      "📱 iOS & Android app control + RF Remote",
      "🛡️ Premium CNC anodized aluminum chassis",
    ],
    specs: [
      { label: "HDMI Standard", value: "HDMI 2.1 with eARC / VRR / ALLM" },
      { label: "Max Resolution", value: "4K @ 120Hz / 8K @ 60Hz" },
      { label: "Latency", value: "< 3 ms Hardware Passthrough" },
      { label: "Inputs / Outputs", value: "4x HDMI 2.1 In / 1x HDMI 2.1 Out" },
      { label: "Color Space", value: "RGB 4:4:4, HDR10+, Dolby Vision" },
      { label: "Power Supply", value: "12V 3A DC Adapter (Included)" },
    ],
    whatsInTheBox: [
      "LightinMotion HDMI 2.1 Sync Box Hub Unit",
      "Ultra High Speed 48Gbps HDMI 2.1 Cable (1.5m)",
      "12V Low Voltage DC Power Adapter",
      "Wireless RF Controller Dial",
      "Mounting Bracket & Rubber Feet",
      "Instruction & Quickstart Manual",
    ],
    tagline: "The ultimate nerve center for your ambient room lighting.",
    category: "TV Sync Set",
    badge: "NEW ARRIVAL",
    basePriceInINR: 3499.0,
    compareAtPriceInINR: 4499.0,
    variants: [
      {
        id: "sync-box-standard",
        name: "HDMI 2.1 Sync Box Hub",
        priceInINR: 3499.0,
        compareAtPriceInINR: 4499.0,
      },
      {
        id: "sync-box-bundle",
        name: "Sync Box + High-Density Strip Bundle",
        priceInINR: 4999.0,
        compareAtPriceInINR: 6299.0,
      },
    ],
    images: [
      "/products/apex/apex-hdmi-21.png",
      "/products/apex/apex-hdmi-20.png",
    ],
    shortDescription:
      "Next-generation HDMI 2.1 sync hub delivering zero-lag room immersion for 4K 120Hz gaming and 8K home theaters.",
    fullDescription: [
      "Bridge your home entertainment and ambient lighting with the LightinMotion HDMI 2.1 Sync Box Hub.",
      "Supporting 4K@120Hz and 8K@60Hz with VRR, ALLM, and HDR10+ passthrough, it translates on-screen action into synchronized ambient illumination across all your LightinMotion lightstrips and bars with zero lag.",
    ],
    features: [
      "HDMI 2.1 48Gbps bandwidth with 4K@120Hz & 8K@60Hz support",
      "Sub-3ms hardware screen analysis algorithm",
      "Auto-input switching for up to 4 gaming consoles and streamers",
    ],
    shippingInfo: [
      "Free express doorstep delivery across India (2 - 4 business days)",
      "7-Day replacement guarantee",
      "6-Month exchange warranty & free lifetime app support",
    ],
    defaultReviews: [],
  },
};

// Aliases for alternate route paths
PRODUCT_CATALOG["cloud-lights"] = PRODUCT_CATALOG["cloudlights"];
PRODUCT_CATALOG["custom-sync-lights"] = PRODUCT_CATALOG["custom-strip-light"];
PRODUCT_CATALOG["hdmi-sync-box"] = PRODUCT_CATALOG["sync-box"];
