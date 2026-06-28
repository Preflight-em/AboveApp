export type WeatherResponse = {
  windSpeed: number | null;
  windDirection: number | null;
  windGust: number | null;
  visibility: number | null;
  temperature: number | null;
  condition: string | null;
  humidity: number | null;
  locationName?: string | null;
};
