import { useMemo } from "react";
import { Circle, CircleMarker, MapContainer, Polyline } from "react-leaflet";
import { FitMap, MapTiles } from "./map-tiles";

export type Position = {
  latitude: number;
  longitude: number;
  accuracy: number;
};
/** The driver's position now, with the way travelled since the page opened. */
export default function DriverMap({
  position,
  trail,
}: {
  position: Position;
  trail: [number, number][];
}) {
  const { latitude, longitude, accuracy } = position;
  const here = useMemo(
    (): [number, number][] => [[latitude, longitude]],
    [latitude, longitude],
  );
  return (
    <MapContainer
      center={here[0]}
      zoom={15}
      scrollWheelZoom={false}
      zoomControl={false}
      className="driverMap"
    >
      <MapTiles />
      {trail.length > 1 && (
        <Polyline
          positions={trail}
          pathOptions={{ color: "#225dde", weight: 4, opacity: 0.55 }}
        />
      )}
      {accuracy > 25 && (
        <Circle
          center={here[0]}
          radius={accuracy}
          pathOptions={{ color: "#225dde", weight: 1, fillOpacity: 0.1 }}
        />
      )}
      <CircleMarker
        center={here[0]}
        radius={10}
        pathOptions={{
          color: "#ffffff",
          fillColor: "#225dde",
          fillOpacity: 1,
          weight: 3,
        }}
      />
      <FitMap points={here} zoom={15} />
    </MapContainer>
  );
}
