/**
 * Print catalogue for the `/shop` collection listing.
 * Titles, prices, and image URLs match the live INPRNT gallery —
 * do not invent products here. Checkout remains on INPRNT.
 */
import { inprntShop } from "@/lib/inprnt";

export type ShopPrint = {
  id: string;
  /** Short display title without gallery suffix. */
  title: string;
  /** Full INPRNT product name (aria / outbound). */
  fullName: string;
  /** Starting USD amount shown on the collection card. */
  price: number;
  priceLabel: string;
  soldOut?: boolean;
  newIn?: boolean;
  /** Collection-card variants revealed on hover. */
  sizes: string[];
  image: {
    src: string;
    src2x: string;
    width: number;
    height: number;
  };
};

export const shopPrints: ShopPrint[] = [
  {
    id: "blood-swan",
    title: "Blood Swan",
    fullName: '"Blood Swan" - SKMNG.CO',
    price: 20,
    priceLabel: "From $20.00",
    newIn: true,
    sizes: ["PRINT"],
    image: {
      src: "https://cdn.inprnt.com/thumbs/55/5c/555cb3a34532b27698d430b980c9ff01.jpg",
      src2x:
        "https://cdn.inprnt.com/thumbs/55/5c/555cb3a34532b27698d430b980c9ff01@2x.jpg",
      width: 540,
      height: 540,
    },
  },
  {
    id: "blood-eye-sin",
    title: "Blood Eye Sin",
    fullName: '"Blood Eye Sin" - SKMNG.CO',
    price: 15,
    priceLabel: "From $15.00",
    newIn: true,
    sizes: ["PRINT"],
    image: {
      src: "https://cdn.inprnt.com/thumbs/65/61/6561c5aac0866b2e9c61e9a68d06a20d.jpg",
      src2x:
        "https://cdn.inprnt.com/thumbs/65/61/6561c5aac0866b2e9c61e9a68d06a20d@2x.jpg",
      width: 540,
      height: 540,
    },
  },
  {
    id: "emotional-res",
    title: "Emotional RES",
    fullName: '"Emotional RES" - SKMNG.CO',
    price: 15,
    priceLabel: "From $15.00",
    newIn: true,
    sizes: ["PRINT"],
    image: {
      src: "https://cdn.inprnt.com/thumbs/57/a4/57a4d6df23e8895ca1a4764a19b289cb.jpg",
      src2x:
        "https://cdn.inprnt.com/thumbs/57/a4/57a4d6df23e8895ca1a4764a19b289cb@2x.jpg",
      width: 540,
      height: 540,
    },
  },
  {
    id: "fleur-bleu",
    title: "Fleur BLEU",
    fullName: '"Fleur BLEU" - SKMNG.CO',
    price: 15,
    priceLabel: "From $15.00",
    newIn: true,
    sizes: ["PRINT"],
    image: {
      src: "https://cdn.inprnt.com/thumbs/15/74/15740da0fc1f0c7a17d01c4bf6043c49.jpg",
      src2x:
        "https://cdn.inprnt.com/thumbs/15/74/15740da0fc1f0c7a17d01c4bf6043c49@2x.jpg",
      width: 540,
      height: 540,
    },
  },
  {
    id: "eye",
    title: "EYE",
    fullName: '"EYE" - SKMNG.CO',
    price: 20,
    priceLabel: "From $20.00",
    newIn: true,
    sizes: ["PRINT"],
    image: {
      src: "https://cdn.inprnt.com/thumbs/b6/61/b661e615daadc55f3f6653c7946139e2.jpg",
      src2x:
        "https://cdn.inprnt.com/thumbs/b6/61/b661e615daadc55f3f6653c7946139e2@2x.jpg",
      width: 540,
      height: 540,
    },
  },
];

export const shopCollectionHref = "#shop-collection";
export const shopGalleryUrl = inprntShop.galleryUrl;

export const shopSizeFilters = Array.from(
  new Set(shopPrints.flatMap((print) => print.sizes)),
);
