import { cache } from "react";
import { getCloudValue, setCloudValue } from "./cloud-store";
import { getAllMergedProducts, resolveCanonicalId } from "./custom-catalog-store";

export interface SetupMediaItem {
  id: string;
  url: string;
  type: "image" | "video";
  caption?: string;
}

export interface SetupStepItem {
  title: string;
  description: string;
}

export interface SetupGuideEntry {
  id: string;
  title: string;
  subtitle?: string;
  tip?: string;
  steps: SetupStepItem[];
  media: SetupMediaItem[];
  updatedAt?: number;
}

export interface SetupGuidesPayload {
  commonWifiSteps: SetupStepItem[];
  commonAppSteps: SetupStepItem[];
  commonMedia: SetupMediaItem[];
  commonNote?: string;
  productGuides: Record<string, SetupGuideEntry>;
  updatedAt?: number;
}

const SETUP_GUIDES_KV_KEY = "lim_setup_guides_v1";

export const DEFAULT_COMMON_WIFI_STEPS: SetupStepItem[] = [
  {
    title: "Power On & Join WLED-AP Hotspot",
    description:
      "Plug in your LIGHTINMOTION device. Open Wi-Fi settings on your phone or laptop, select the 'WLED-AP' network, and enter password 'wled1234'.",
  },
  {
    title: "Open Browser Config -> WiFi & Network",
    description:
      "Once connected, your browser will automatically open the WLED setup portal (if it doesn't open automatically, open any browser and go to http://4.3.2.1). Tap 'Config', then open 'WiFi Setup / WiFi and Network'.",
  },
  {
    title: "Enter Your 2.4 GHz Home Wi-Fi or Laptop Hotspot",
    description:
      "Enter your home Wi-Fi Name (SSID) and Password — make sure it is a 2.4 GHz network (5 GHz-only networks are not supported by the controller). Alternatively, you can turn on your laptop's 2.4 GHz Mobile Hotspot and enter those hotspot credentials here, then click 'Save & Connect'.",
  },
];

export const DEFAULT_COMMON_APP_STEPS: SetupStepItem[] = [
  {
    title: "Ensure Same Network Connection",
    description:
      "Open the LIGHTINMOTION App on your Windows PC or Mac. Make sure your computer and your LIGHTINMOTION controller are connected to the same 2.4 GHz Wi-Fi network (or your laptop hotspot).",
  },
  {
    title: "Connect Your Device in the App",
    description:
      "Click 'Add / Scan Device' inside the LIGHTINMOTION App. Select your discovered controller (or enter its IP address manually from your router/hotspot connected devices list) to pair it cleanly.",
  },
  {
    title: "Set Screen Layout & Edge LED Zones",
    description:
      "Open the 'Layout' tab in the app. Choose your device preset (Monitor 3-Side/4-Side, TV Backlight, Dual Bars, Corner Lamp, or Strip/Cloud), verify Left / Top / Right / Bottom LED orientation and starting corner, and click Apply.",
  },
  {
    title: "Choose Screen Sync, Music, or Effects",
    description:
      "Toggle live Screen Sync for zero-latency ambient colors matching every frame, Music Sync for beat-reactive lighting, or solid custom lighting scenes — then save your preset.",
  },
];

const DEFAULT_PRODUCT_GUIDES: Record<string, Omit<SetupGuideEntry, "media">> = {
  "monitor-backlight": {
    id: "monitor-backlight",
    title: "LightinMotion Monitor Backlight",
    subtitle: "3-Side or 4-Side PC Monitor Sync Strip Setup",
    tip: "Clean the back bezel with an alcohol wipe before peeling adhesive so corner bends stay flush long-term.",
    steps: [
      {
        title: "Unbox & Test Strip Before Sticking",
        description:
          "Unroll the LED strip carefully on your desk, connect the controller and power adapter briefly, and confirm every LED segment lights up cleanly.",
      },
      {
        title: "Mount Strip Along Rear Monitor Edges",
        description:
          "Peel the backing gradually starting from the bottom-left or bottom-right corner near your cable grommet. Use the corner bends cleanly around the Left, Top, Right (and Bottom if 4-side) edges.",
      },
      {
        title: "Connect Power & Complete WLED Wi-Fi Setup",
        description:
          "Plug in the power adapter/USB lead. Connect your phone or laptop to 'WLED-AP' (password: 'wled1234'), open Config -> WiFi & Network in the browser, and save your 2.4 GHz Wi-Fi or laptop hotspot.",
      },
      {
        title: "Configure Monitor Layout in LIGHTINMOTION App",
        description:
          "Open the LIGHTINMOTION App on your PC, connect the detected Monitor Backlight controller, go to Layout, select your monitor aspect ratio (16:9 / 21:9), confirm the exact LED count per edge and clockwise/counter-clockwise direction, and enable Screen Sync.",
      },
    ],
  },
  "tv-backlight": {
    id: "tv-backlight",
    title: "LightinMotion TV Backlight",
    subtitle: "Living Room TV & Home Theater Bias Lighting Setup",
    tip: "Keep the strip 3–5 cm inward from the outer edge of the TV so wall projection stays wide and evenly diffused.",
    steps: [
      {
        title: "Prepare Back of TV Frame",
        description:
          "Wipe dust from the back perimeter of your TV with a dry cloth. Plan where your power cable exits toward your wall socket or surge protector.",
      },
      {
        title: "Attach LED Strip & Corner Clips",
        description:
          "Stick the LED strip around all four edges behind the TV using the corner mounting clips so the strip never kinks at 90-degree corners.",
      },
      {
        title: "Power Up & Pair WLED Wi-Fi (2.4 GHz)",
        description:
          "Connect the controller to the high-output power supply. Join 'WLED-AP' (password: 'wled1234'), go to Config -> WiFi & Network in the browser, and enter your 2.4 GHz home Wi-Fi name and password (or laptop hotspot).",
      },
      {
        title: "Set TV Screen Layout in LIGHTINMOTION App",
        description:
          "Connect your device in the LIGHTINMOTION App, open Layout, match the Left/Top/Right/Bottom LED segment numbers to how you mounted the strip on your TV, enable black-bar crop if watching movies, and start Sync.",
      },
    ],
  },
  "bar-lights": {
    id: "bar-lights",
    title: "LightinMotion Bar Lights",
    subtitle: "Dual Desk / Monitor Ambient Light Bars Setup",
    tip: "Angle the light bars 35°–45° toward the rear wall for soft halo lighting with zero glare on your screen.",
    steps: [
      {
        title: "Assemble Desk Stands or Rear VESA Mounts",
        description:
          "Snap both light bars into their weighted desk bases (vertical/horizontal orientation) or attach them behind the left and right edges of your monitor.",
      },
      {
        title: "Link Left/Right Bars & Power Supply",
        description:
          "Plug the inter-bar Y-cable into the controller box (keeping Left and Right oriented properly) and connect the 5V/12V power brick.",
      },
      {
        title: "Connect via WLED-AP Wi-Fi",
        description:
          "Join the 'WLED-AP' Wi-Fi network with password 'wled1234'. In the browser portal open Config -> WiFi & Network and enter your 2.4 GHz Wi-Fi credentials or laptop hotspot.",
      },
      {
        title: "Assign Dual-Bar Layout in LIGHTINMOTION App",
        description:
          "Pair the Bar Lights controller in the LIGHTINMOTION App, open Layout -> Dual Light Bars, assign Bar 1 to the Left edge of your display and Bar 2 to the Right edge, and enable Screen or Audio Reactive Sync.",
      },
    ],
  },
  "lamp-lights": {
    id: "lamp-lights",
    title: "LightinMotion Lamp Light",
    subtitle: "Minimalist Corner Floor / Desk Ambient Lamp Setup",
    tip: "Place the lamp ~25–35 cm away from a matte wall corner for smooth vertical gradient wash.",
    steps: [
      {
        title: "Assemble Base & Diffuser Column",
        description:
          "Lock the aluminum stand segments together gently without pinching the inner LED connector cable, tighten the floor/desk base screws, and fit the silicone diffuser flush.",
      },
      {
        title: "Position & Connect Power Adapter",
        description:
          "Place the lamp facing your corner wall or behind your desk, route the cord neatly, and plug in the included DC power adapter.",
      },
      {
        title: "Pair WLED-AP to 2.4 GHz Wi-Fi",
        description:
          "Connect to 'WLED-AP' (password: 'wled1234'), open Config -> WiFi & Network in your browser, and enter your 2.4 GHz Wi-Fi name and password or laptop hotspot.",
      },
      {
        title: "Set Vertical Layout in LIGHTINMOTION App",
        description:
          "Connect the Lamp Light inside the LIGHTINMOTION App, select Vertical Column layout under Layout settings to sync with desktop highlights or pick multi-color gradient / music scenes.",
      },
    ],
  },
  "custom-strip-light": {
    id: "custom-strip-light",
    title: "LightinMotion Custom Sync Lights",
    subtitle: "Under-Desk, Wall & Custom Contour LED Strip Setup",
    tip: "Only cut the strip on marked scissor/copper pad lines — cutting elsewhere damages that LED segment.",
    steps: [
      {
        title: "Measure Surface & Plan Route",
        description:
          "Measure your desk edge, shelf, or wall contour before peeling adhesive. Wipe dust or oil off metal/wood surfaces first.",
      },
      {
        title: "Install Clips & Route Power Lead",
        description:
          "Attach mounting clips at corners and turns, press the strip firmly along the path, and keep the controller within reach of your wall outlet.",
      },
      {
        title: "Configure WLED Wi-Fi (wled1234)",
        description:
          "Power on the strip, connect to 'WLED-AP' using password 'wled1234', visit Config -> WiFi & Network in the browser popup, and save your 2.4 GHz Wi-Fi or laptop hotspot.",
      },
      {
        title: "Set Total LED Length & Layout in App",
        description:
          "Open the LIGHTINMOTION App, connect your device, open Layout to confirm total LED count and edge mapping (Single Strip / Desk Edge / Custom), and test live Screen Sync or palettes.",
      },
    ],
  },
  cloudlights: {
    id: "cloudlights",
    title: "LightinMotion Cloud Lights",
    subtitle: "Thunderstorm Diffuser Ceiling & Wall Cloud Setup",
    tip: "Keep the fluffy diffuser well clear of overloaded sockets and shape layers evenly for authentic lightning flashes.",
    steps: [
      {
        title: "Mount Ceiling Backing & Clips",
        description:
          "Clean your ceiling or wall surface and install the lightweight backing strips or clear hooks arranged in an organic cloud silhouette.",
      },
      {
        title: "Lay LED Channels & Fluff Cloud Texture",
        description:
          "Loop the addressable RGB strip across the backing for balanced glow, then gently layer and tease the flame-retardant cloud cotton around the strips.",
      },
      {
        title: "Connect WLED-AP to 2.4 GHz Wi-Fi",
        description:
          "Plug in the power adapter, connect to 'WLED-AP' (password: 'wled1234'), open Config -> WiFi & Network in your browser, and enter your 2.4 GHz Wi-Fi or laptop hotspot details.",
      },
      {
        title: "Activate Lightning & Ambient Modes in App",
        description:
          "Link your Cloud Lights controller in the LIGHTINMOTION App, configure the Cloud / Ambient zone under Layout, and try Storm Lightning, Sunset Sky, or Music Sync modes.",
      },
    ],
  },
  "sync-box": {
    id: "sync-box",
    title: "HDMI 2.1 Sync Box",
    subtitle: "Zero-Latency Console / FireTV / Apple TV HDMI Sync Setup",
    tip: "Always use certified Ultra High Speed HDMI cables on both IN and OUT ports for 4K 120Hz / HDR signal stability.",
    steps: [
      {
        title: "Wire HDMI Source -> Sync Box -> TV",
        description:
          "Connect your PS5 / Xbox / Apple TV / PC HDMI cable into the Sync Box 'HDMI IN' port, and connect another HDMI cable from 'HDMI OUT' to your TV or monitor.",
      },
      {
        title: "Attach Backlight LED Strip & Power",
        description:
          "Connect the TV/Monitor backlight strip connector and main power supply into the HDMI Sync Box.",
      },
      {
        title: "Complete WLED Wi-Fi Setup",
        description:
          "On your phone or laptop, connect to 'WLED-AP' (password: 'wled1234'), navigate to Config -> WiFi & Network in the browser, and save your 2.4 GHz home Wi-Fi or laptop hotspot.",
      },
      {
        title: "Calibrate Screen Edge Layout in LIGHTINMOTION App",
        description:
          "Connect to the Sync Box in the LIGHTINMOTION App, open Layout, verify LED count per edge and starting corner around your TV, and enable Auto-On when HDMI signal wakes.",
      },
    ],
  },
};

function buildGenericStepsForProduct(title: string): Omit<SetupGuideEntry, "media"> {
  return {
    id: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    title,
    subtitle: "Step-by-Step Hardware, Wi-Fi & App Setup Guide",
    tip: "Always connect to a 2.4 GHz Wi-Fi network (or laptop hotspot) during WLED Wi-Fi setup.",
    steps: [
      {
        title: `Unbox & Mount Your ${title}`,
        description:
          "Clean the installation surface, position your hardware or LED strip securely along your setup, and connect all data & power cables firmly.",
      },
      {
        title: "Power On & Connect to WLED-AP",
        description:
          "Connect your phone or laptop to the 'WLED-AP' Wi-Fi network using password 'wled1234', then go to Config -> WiFi & Network in the browser window.",
      },
      {
        title: "Save 2.4 GHz Home Wi-Fi or Laptop Hotspot",
        description:
          "Enter your 2.4 GHz home Wi-Fi SSID & password (or laptop mobile hotspot credentials) and click Save & Connect.",
      },
      {
        title: "Pair & Configure Layout in LIGHTINMOTION App",
        description:
          "Open the LIGHTINMOTION App on the same network, scan & connect your device, configure your LED Layout zones, and choose Screen Sync or Lighting Scenes.",
      },
    ],
  };
}

export const getSetupGuidesData = cache(async (): Promise<SetupGuidesPayload> => {
  const [saved, products] = await Promise.all([
    getCloudValue<Partial<SetupGuidesPayload>>(SETUP_GUIDES_KV_KEY, {}),
    getAllMergedProducts(),
  ]);

  const savedProductGuides = saved?.productGuides || {};
  const mergedProductGuides: Record<string, SetupGuideEntry> = {};

  for (const prod of products) {
    const canonicalId = resolveCanonicalId(prod.id);
    const defaultTemplate =
      DEFAULT_PRODUCT_GUIDES[canonicalId] ||
      DEFAULT_PRODUCT_GUIDES[prod.id] ||
      buildGenericStepsForProduct(prod.title);
    const override = savedProductGuides[canonicalId] || savedProductGuides[prod.id];

    mergedProductGuides[canonicalId] = {
      id: canonicalId,
      title: override?.title || prod.title || defaultTemplate.title,
      subtitle: override?.subtitle ?? defaultTemplate.subtitle,
      tip: override?.tip ?? defaultTemplate.tip,
      steps:
        Array.isArray(override?.steps) && override.steps.length > 0
          ? override.steps
          : defaultTemplate.steps,
      media: Array.isArray(override?.media) ? override.media : [],
      updatedAt: override?.updatedAt,
    };
  }

  return {
    commonWifiSteps:
      Array.isArray(saved?.commonWifiSteps) && saved.commonWifiSteps.length > 0
        ? saved.commonWifiSteps
        : DEFAULT_COMMON_WIFI_STEPS,
    commonAppSteps:
      Array.isArray(saved?.commonAppSteps) && saved.commonAppSteps.length > 0
        ? saved.commonAppSteps
        : DEFAULT_COMMON_APP_STEPS,
    commonMedia: Array.isArray(saved?.commonMedia) ? saved.commonMedia : [],
    commonNote:
      saved?.commonNote ||
      "Note: WLED controllers connect ONLY on 2.4 GHz Wi-Fi bands (5 GHz-only networks will not work). You can also use your Windows/Mac laptop hotspot on 2.4 GHz.",
    productGuides: mergedProductGuides,
    updatedAt: saved?.updatedAt,
  };
});

export async function saveSetupGuidesPatch(patch: {
  target: "common" | string;
  commonWifiSteps?: SetupStepItem[];
  commonAppSteps?: SetupStepItem[];
  commonMedia?: SetupMediaItem[];
  commonNote?: string;
  guide?: Partial<SetupGuideEntry>;
}): Promise<{ persistedToCloud: boolean; provider: string; data: SetupGuidesPayload; error?: string }> {
  const currentRaw = await getCloudValue<Partial<SetupGuidesPayload>>(SETUP_GUIDES_KV_KEY, {});
  const nextRaw: Partial<SetupGuidesPayload> = {
    commonWifiSteps: currentRaw?.commonWifiSteps,
    commonAppSteps: currentRaw?.commonAppSteps,
    commonMedia: currentRaw?.commonMedia,
    commonNote: currentRaw?.commonNote,
    productGuides: { ...(currentRaw?.productGuides || {}) },
    updatedAt: Date.now(),
  };

  if (patch.target === "common") {
    if (patch.commonWifiSteps) nextRaw.commonWifiSteps = patch.commonWifiSteps;
    if (patch.commonAppSteps) nextRaw.commonAppSteps = patch.commonAppSteps;
    if (patch.commonMedia !== undefined) nextRaw.commonMedia = patch.commonMedia;
    if (patch.commonNote !== undefined) nextRaw.commonNote = patch.commonNote;
  } else if (patch.guide) {
    const canonicalId = resolveCanonicalId(patch.target);
    const prevGuide = nextRaw.productGuides![canonicalId] || {
      id: canonicalId,
      title: patch.guide.title || canonicalId,
      steps: [],
      media: [],
    };
    nextRaw.productGuides![canonicalId] = {
      ...prevGuide,
      ...patch.guide,
      id: canonicalId,
      media: patch.guide.media !== undefined ? patch.guide.media : prevGuide.media || [],
      steps: patch.guide.steps !== undefined ? patch.guide.steps : prevGuide.steps || [],
      updatedAt: Date.now(),
    };
  }

  const persist = await setCloudValue(SETUP_GUIDES_KV_KEY, nextRaw);
  const merged = await getSetupGuidesData();
  return {
    persistedToCloud: persist.persistedToCloud,
    provider: persist.provider,
    data: merged,
    error: persist.error,
  };
}
