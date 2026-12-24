/* Data credits. Written by the build. n name, h holder, lic licence, d domain; id and url only for
   the feeds this page calls itself. */
window.DOMAINS = ["Mobility", "People", "Land and buildings", "Environment", "Hazards", "Earth observation"];
window.SOURCES = [
  {"d": "Mobility", "n": "Bus timetables (open feed)"},
  {"d": "Mobility", "n": "Suburban rail timetables (open feed)"},
  {"d": "Mobility", "n": "What the agencies have announced, from press reports and tender papers"},
  {"d": "Land and buildings", "n": "BMC administrative ward boundaries", "h": "DataMeet Municipal Spatial Data", "lic": "CC BY-SA 2.5 IN"},
  {"d": "Land and buildings", "n": "BMC electoral ward boundaries, 2017", "h": "DataMeet Municipal Spatial Data", "lic": "CC BY-SA 2.5 IN"},
  {"d": "Land and buildings", "n": "Slum cluster footprints", "h": "Slum Rehabilitation Authority map, digitised by DataMeet", "lic": "CC BY-SA 2.5 IN"},
  {"d": "People", "n": "Census 2011 ward tables", "h": "MCGM Public Health Department", "lic": "Government publication"},
  {"d": "Mobility", "n": "Metro station positions", "h": "OpenStreetMap contributors", "lic": "ODbL"},
  {"d": "Mobility", "n": "Live bus positions (open feed)", "id": "rt_vp", "url": "https://maps.reclaim.city/mumbai/rt/vehicle_positions.json"},
  {"d": "Mobility", "n": "Live bus delays (open feed)", "id": "rt_tu", "url": "https://maps.reclaim.city/mumbai/rt/trip_updates.json"},
  {"d": "Environment", "n": "Weather now and 48-hour forecast", "h": "Open-Meteo", "lic": "CC BY 4.0", "id": "om_wx", "url": "https://api.open-meteo.com/v1/forecast?latitude=19.076&longitude=72.8777&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,wind_speed_10m&hourly=precipitation&forecast_days=2&timezone=Asia%2FKolkata"},
  {"d": "Environment", "n": "Modelled air quality", "h": "Open-Meteo, from Copernicus CAMS", "lic": "CC BY 4.0", "id": "om_aq", "url": "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=18.94,19.02,19.12,19.23,19.08&longitude=72.83,72.84,72.84,72.86,72.91&current=pm2_5,pm10,nitrogen_dioxide,ozone&hourly=pm2_5&past_days=1&forecast_days=1&timezone=Asia%2FKolkata"},
  {"d": "Hazards", "n": "Sea level and waves", "h": "Open-Meteo Marine", "lic": "CC BY 4.0", "id": "om_sea", "url": "https://marine-api.open-meteo.com/v1/marine?latitude=18.93&longitude=72.80&hourly=sea_level_height_msl,wave_height&forecast_days=2&timezone=Asia%2FKolkata"},
  {"d": "Land and buildings", "n": "OpenStreetMap features", "h": "OpenStreetMap contributors, via the Overpass API", "lic": "ODbL"},
  {"d": "Mobility", "n": "Main roads and traffic signals (OpenStreetMap)", "h": "OpenStreetMap contributors, via the Overpass API", "lic": "ODbL"},
  {"d": "Hazards", "n": "Earthquake catalogue", "h": "US Geological Survey", "lic": "Public domain", "id": "usgs", "url": "https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=19.07&longitude=72.87&maxradiuskm=600&minmagnitude=3&limit=20&orderby=time"},
  {"d": "Land and buildings", "n": "Street basemap tiles", "h": "OpenStreetMap", "lic": "ODbL"},
  {"d": "Environment", "n": "CPCB real-time air quality monitors", "h": "Central Pollution Control Board, via data.gov.in", "lic": "Government Open Data Licence India"},
  {"d": "Earth observation", "n": "ESA WorldCover land cover", "h": "European Space Agency", "lic": "CC BY 4.0"},
  {"d": "Earth observation", "n": "Sentinel-2 imagery catalogue", "h": "Copernicus, through the Earth Search catalogue on AWS", "lic": "Free and open"},
  {"d": "Hazards", "n": "Copernicus elevation model, 30 m", "h": "European Space Agency, hosted as open data on Amazon S3", "lic": "Free and open"},
  {"d": "Mobility", "n": "Vahan vehicle registrations", "h": "MoRTH and NIC, Parivahan Analytics", "lic": "Government dashboard"},
  {"d": "Mobility", "n": "FASTag transactions at highway fee plazas", "h": "IHMCL", "lic": "Published reports"},
  {"d": "Hazards", "n": "Road Accidents in India, cities above a million", "h": "MoRTH Transport Research Wing", "lic": "Government publication"},
  {"d": "Hazards", "n": "Mumbai Road Safety Annual Report", "h": "Mumbai Traffic Control Branch with BIGRS", "lic": "Government publication"},
  {"d": "Hazards", "n": "Rain forecast ensemble", "h": "Open-Meteo, from the ECMWF ensemble", "lic": "CC BY 4.0"},
  {"d": "Hazards", "n": "Past weather since 1940", "h": "Open-Meteo, from the ERA5 reanalysis", "lic": "CC BY 4.0"},
  {"d": "Hazards", "n": "River flow forecast", "h": "Open-Meteo, from the GloFAS model", "lic": "CC BY 4.0"},
  {"d": "Hazards", "n": "Climate projections to 2050", "h": "Open-Meteo, from downscaled CMIP6 models", "lic": "CC BY 4.0"},
  {"d": "Hazards", "n": "Disaster alerts", "h": "Global Disaster Alert and Coordination System (United Nations and European Commission)", "lic": "Free with attribution"},
  {"d": "Land and buildings", "n": "Place search", "h": "OpenStreetMap, Nominatim service", "lic": "ODbL"},
  {"d": "Mobility", "n": "Driving distances on the open road map"},
  {"d": "Mobility", "n": "Road travel times with traffic", "h": "Google Maps"}
];
window.SOURCES_MORE = 48;
