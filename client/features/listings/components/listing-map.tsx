import L from "leaflet";
import markerImage from "leaflet/dist/images/marker-icon.png";
import markerImageRetina from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { MapPin } from "../../../../shared/listings.ts";

const pinIcon = L.icon({
  iconUrl: markerImage, iconRetinaUrl: markerImageRetina, shadowUrl: markerShadow,
  iconSize: [25, 41], iconAnchor: [12, 41], shadowSize: [41, 41],
});

export default function ListingMap({ pin, onPick }: { pin: MapPin | null; onPick?: (pin: MapPin) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.Marker | null>(null);
  const pick = useRef(onPick);
  const initialPin = useRef(pin);
  const editable = Boolean(onPick);

  useEffect(() => { pick.current = onPick; }, [onPick]);
  useEffect(() => {
    if (!container.current) return;
    const initial = initialPin.current;
    const instance = L.map(container.current, { scrollWheelZoom: false, minZoom: 2 }).setView(
      initial ? [initial.latitude, initial.longitude] : [20.6, 78.9], initial ? 14 : 5,
    );
    instance.attributionControl?.setPrefix(false);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
      noWrap: true,
    }).addTo(instance);
    if (editable) {
      instance.on("click", ({ latlng }: L.LeafletMouseEvent) => {
        const wrapped = latlng.wrap();
        pick.current?.({ latitude: Number(wrapped.lat.toFixed(6)), longitude: Number(wrapped.lng.toFixed(6)) });
      });
    }
    map.current = instance;
    return () => {
      instance.remove();
      map.current = null;
      marker.current = null;
    };
  }, [editable]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    if (!pin) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    const position: L.LatLngTuple = [pin.latitude, pin.longitude];
    if (marker.current) marker.current.setLatLng(position);
    else marker.current = L.marker(position, { icon: pinIcon, alt: "Hotel location", interactive: false }).addTo(instance);
    if (!instance.getBounds().contains(position)) instance.panTo(position);
  }, [pin, editable]);

  return <div ref={container} role="region" aria-label={editable ? "Choose the hotel map pin" : "Hotel location map"} className="relative isolate h-72 w-full overflow-hidden rounded-xl bg-stone-100 sm:h-80" />;
}
