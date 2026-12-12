import type { ReviewItem } from "./product-catalog";

export interface ExtendedReviewItem extends ReviewItem {
  productId?: string;
  productName?: string;
  location?: string;
  createdAt?: string;
  customerEmail?: string;
  source?: "customer" | "admin" | "seed";
}

export const SEED_REVIEWS_BY_PRODUCT: Record<string, ExtendedReviewItem[]> = {
  "bar-lights": [
    {
      id: "review-095e611c-d2a0-49e3-9c3e-6992d2ca5b80",
      productId: "bar-lights",
      productName: "LightinMotion Bar Lights",
      author: "Abhaykushwaha",
      location: "Shimla, Himachal Pradesh, India",
      rating: 5,
      date: "October 4, 2026 • Shimla, Himachal Pradesh, India",
      title: "",
      comment:
        "Best barlight I've found on internet under budget with sync feature, music sync feature",
      verified: true,
      helpfulCount: 0,
      media: [
        {
          id: "rev-img-095e611c",
          type: "image",
          url: "https://s3.amazonaws.com/me.judge.review-images/lightinmotion/1791157072__inbound3924782260441822679__original.png",
          name: "Customer Bar Light Setup",
        },
      ],
    },
  ],
  "monitor-backlight": [
    {
      id: "review-ff8b5780-c41d-42c1-a8c2-e5bc61729823",
      productId: "monitor-backlight",
      productName: "LightinMotion Monitor Backlight",
      author: "Simna Graphics",
      location: "Surat, Gujarat, India",
      rating: 5,
      date: "November 23, 2026 • Surat, Gujarat, India",
      title: "",
      comment:
        "Absolutely amazing product! The LIGHTINMOTION  WLED lights behind my monitor look fantastic and completely transform my desk setup. The lighting effects are smooth, vibrant, and beautiful, creating an incredible ambience while working or gaming. The quality exceeded my expectations, and I'm genuinely impressed with the overall experience. Highly recommended! ⭐⭐⭐⭐⭐",
      verified: true,
      helpfulCount: 0,
      media: [
        {
          id: "rev-img-ff8b-1",
          type: "image",
          url: "https://s3.amazonaws.com/me.judge.review-images/lightinmotion/1795442288__105459__original.jpg",
          name: "Monitor Backlight Setup 1",
        },
        {
          id: "rev-img-ff8b-2",
          type: "image",
          url: "https://s3.amazonaws.com/me.judge.review-images/lightinmotion/1795442291__105454__original.jpg",
          name: "Monitor Backlight Setup 2",
        },
        {
          id: "rev-img-ff8b-3",
          type: "image",
          url: "https://s3.amazonaws.com/me.judge.review-images/lightinmotion/1795442294__105453__original.jpg",
          name: "Monitor Backlight Setup 3",
        },
      ],
    },
    {
      id: "review-727fbc03-fd2d-411d-ba88-1703a3d563df",
      productId: "monitor-backlight",
      productName: "LightinMotion Monitor Backlight",
      author: "Tarun M K",
      location: "Bengaluru, Karnataka, India",
      rating: 5,
      date: "November 23, 2026 • Bengaluru, Karnataka, India",
      title: "",
      comment: "The sync is very good 💯😊",
      verified: true,
      helpfulCount: 0,
      media: [],
    },
    {
      id: "review-23e7fa88-7475-49ac-9d9a-c3e36a6aeabf",
      productId: "monitor-backlight",
      productName: "LightinMotion Monitor Backlight",
      author: "Deep Shrimali",
      location: "Ahmedabad, Gujarat, India",
      rating: 5,
      date: "November 10, 2026 • Ahmedabad, Gujarat, India",
      title: "",
      comment:
        "The lights sync so well with the screen. It seems so good while watching different types of content.",
      verified: true,
      helpfulCount: 0,
      media: [],
    },
    {
      id: "review-1952693d-7a22-497e-9287-c6ad4aaed60c",
      productId: "monitor-backlight",
      productName: "LightinMotion Monitor Backlight",
      author: "Kcs_playz",
      location: "Bhubaneswar, Odisha, India",
      rating: 5,
      date: "November 8, 2026 • Bhubaneswar, Odisha, India",
      title: "",
      comment:
        "Finally found a monitor sync light that brings serious RGB immersion at an affordable price. Big thanks to @LightInMotion for sending this over and transforming the desk vibe! 🕹️🌈",
      verified: true,
      helpfulCount: 0,
      media: [],
    },
    {
      id: "review-55a6b5fa-6147-491e-a77f-66c20110478b",
      productId: "monitor-backlight",
      productName: "LightinMotion Monitor Backlight",
      author: "Mustafa Ali Ansari",
      location: "Gurugram, Haryana, India",
      rating: 5,
      date: "November 7, 2026 • Gurugram, Haryana, India",
      title: "",
      comment:
        "Honestly, I'm really impressed with this monitor backlight! The video sync and music reactive modes work amazingly well, and it offers tons of effects with great software support. The LED strip is also surprisingly long — I managed to install 3 layers behind my 24-inch monitor. Definitely a great addition to my setup!",
      verified: true,
      helpfulCount: 0,
      media: [],
    },
    {
      id: "review-254028dc-923e-4036-9e7c-2ddfcd812f4a",
      productId: "monitor-backlight",
      productName: "LightinMotion Monitor Backlight",
      author: "Aromals",
      location: "Kochi, Kerala, India",
      rating: 5,
      date: "October 21, 2026 • Kochi, Kerala, India",
      title: "",
      comment: "Very good product and very good customer service",
      verified: true,
      helpfulCount: 0,
      media: [],
    },
    {
      id: "review-ace71b48-6347-43e9-9e4d-576897b59992",
      productId: "monitor-backlight",
      productName: "LightinMotion Monitor Backlight",
      author: "Prithvi rayalwar",
      location: "Hyderabad, Telangana, India",
      rating: 5,
      date: "October 18, 2026 • Hyderabad, Telangana, India",
      title: "",
      comment:
        "The product is very good and the light quality is also good but there was a lot of issues with dilivery",
      verified: true,
      helpfulCount: 0,
      media: [],
    },
    {
      id: "review-c915d9b5-0545-4ca4-bd99-6acdc2ad8e7d",
      productId: "monitor-backlight",
      productName: "LightinMotion Monitor Backlight",
      author: "Armaanguraya",
      location: "Karnāl, Haryana, India",
      rating: 5,
      date: "October 14, 2026 • Karnāl, Haryana, India",
      title: "",
      comment: "Light are really very good . And for this price it’s amazing.",
      verified: true,
      helpfulCount: 0,
      media: [],
    },
    {
      id: "review-1cf269ac-d5d6-4451-9e1f-a7601f5dc585",
      productId: "monitor-backlight",
      productName: "LightinMotion Monitor Backlight",
      author: "Ayush",
      location: "Panipat, Haryana, India",
      rating: 5,
      date: "October 5, 2026 • Panipat, Haryana, India",
      title: "",
      comment:
        "I have been using it from a long time its been 6m but still the sync is working fine and they have their own dedicated app for all the features of the these lights effects are crazy which bosst my gaming or watching movies experience. Their customer support is very supportive. When i receive the product and they explained everything step by step for the setup in the call. Full worth of money.",
      verified: true,
      helpfulCount: 0,
      media: [
        {
          id: "rev-img-1cf269ac",
          type: "image",
          url: "https://s3.amazonaws.com/me.judge.review-images/lightinmotion/1791216936__screenshot_2026-10-03-20-49-12-997_comga__original.jpg",
          name: "Monitor Backlight App & Sync Setup",
        },
      ],
    },
  ],
  "tv-backlight": [
    {
      id: "review-68110c92-df3f-4f4f-b9c8-6c8ddf9d054c",
      productId: "tv-backlight",
      productName: "LightinMotion TV Backlight",
      author: "Adiprofessional",
      location: "Madurai, Tamil Nadu, India",
      rating: 5,
      date: "November 7, 2026 • Madurai, Tamil Nadu, India",
      title: "",
      comment:
        "The best I was waiting for .... 🔥🔥🎉... Loved the sync so much under this budget ... Thank you Lightinmotion",
      verified: true,
      helpfulCount: 0,
      media: [],
    },
  ],
  store: [],
};
