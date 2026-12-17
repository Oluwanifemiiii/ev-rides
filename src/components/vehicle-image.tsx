import Image, { type StaticImageData } from "next/image";
import minibusHotel from "@/assets/vehicles/up-minibus-hotel.jpg";
import minibusOutdoor from "@/assets/vehicles/up-minibus-outdoor.jpg";
import van from "@/assets/vehicles/up-van.jpg";

/** Photos from the operator's UP Minibus and UP VAN product sheets. */
const photos = {
  minibus: { src: minibusHotel, alt: "Grey UP electric minibus parked outside a hotel entrance" },
  "minibus-outdoor": { src: minibusOutdoor, alt: "UP electric minibus parked at a roadside stop" },
  van: { src: van, alt: "Mint-green UP electric van on a city road" },
} satisfies Record<string, { src: StaticImageData; alt: string }>;

export type VehiclePhoto = keyof typeof photos;

/**
 * A cover-cropped vehicle photo. Give it a size or aspect ratio via className.
 * `sizes` should describe how wide it renders so the right file is served.
 */
export function VehicleImage({
  kind,
  className = "",
  sizes = "(min-width: 1024px) 33vw, 100vw",
  preload,
  position = "center",
}: {
  kind: VehiclePhoto;
  className?: string;
  sizes?: string;
  preload?: boolean;
  position?: string;
}) {
  const photo = photos[kind];
  return (
    <div className={`relative overflow-hidden bg-line ${className}`}>
      <Image
        src={photo.src}
        alt={photo.alt}
        fill
        sizes={sizes}
        placeholder="blur"
        preload={preload}
        fetchPriority={preload ? "high" : undefined}
        className="object-cover"
        style={{ objectPosition: position }}
      />
    </div>
  );
}
