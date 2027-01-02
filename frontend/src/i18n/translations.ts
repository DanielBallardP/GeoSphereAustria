import type { AppLanguage } from "../store/preferencesStore";
import type { ClimateLayerId, DataHonestyTier } from "../types/layers";

export interface LayerHazardDisclaimer {
  text: string;
  officialLabel: string;
  officialUrl: string;
}

export interface LayerCitizenInfo {
  title: string;
  shortTitle: string;
  what: string;
  why: string;
  howToRead: string;
  source: string;
  hazardDisclaimer?: LayerHazardDisclaimer;
}

export const LAYER_CITIZEN_INFO: Record<AppLanguage, Record<ClimateLayerId, LayerCitizenInfo>> = {
  en: {
    groundwater: {
      title: "Groundwater & WISA Aquifers",
      shortTitle: "Groundwater",
      what: "Shows groundwater levels in Austria's major gravel basins (like Welser Heide, Marchfeld, or Grazer Feld) plus live 3D monitoring wells.",
      why: "Over 99% of Austria's drinking water comes from groundwater and springs. Low levels warn early about summer drought and irrigation stress.",
      howToRead: "Red/amber = unusually low levels; green = normal; blue = high. Gray alpine karst areas show spring systems where flat 2D interpolation is not valid.",
      source: "eHYD / BMLUK, hydro.ooe.gv.at, Tirol & Kärnten (CC BY 4.0)",
    },
    river_gauges: {
      title: "River Discharge & Flood Gauges",
      shortTitle: "River Gauges",
      what: "Live water flow (m³/s), river level (cm), and official Austrian flood alert tiers at 400+ gauges along the Danube, Inn, Salzach, Traun, Enns, Mur, and Drau.",
      why: "Tracks both dangerous flood waves (HQ1 to HQ30+) and summer low-water droughts that impact shipping, hydropower, and river ecosystems.",
      howToRead: "Dot size scales with river flow. Amber = low water; green = normal; blue = elevated; orange/red/purple with white rings = active HQ1–HQ30+ flood warnings.",
      source: "eHYD WFS, Land Kärnten & Land Tirol (CC BY 4.0)",
    },
    glaciers_gi5: {
      title: "Austrian Glaciers (GI1–GI5)",
      shortTitle: "Glaciers",
      what: "Historical ice outlines of Austria's largest glaciers (Pasterze, Gepatschferner, Dachstein, etc.) from 1969–2023 plus modeled retreat up to 2100.",
      why: "Glaciers act as Austria's frozen summer water towers, feeding rivers and hydropower during hot, dry July–August weeks.",
      howToRead: "Cyan ice polygons shrink as you drag the timeline forward. Use the epoch buttons (1969–2023) or future warming pathways to watch ice loss.",
      source: "Austrian Glacier Inventories GI1–GI5 / ÖAW & Univ. Innsbruck",
    },
    temperature: {
      title: "Air Temperature (Lapse-Rate)",
      shortTitle: "Temperature",
      what: "Continuous 1 km terrain-draped air temperature across Austrian valleys and Alpine peaks, driven by live TAWES weather stations or 1961–2100 climate projections.",
      why: "Austria is warming nearly twice as fast as the global average, shifting growing seasons, snowlines, and summer heat stress.",
      howToRead: "Indigo/blue = freezing alpine peaks; green = mild valleys; orange/red = hot lowlands. Toggle 'Δ Baseline' to see warming relative to 1991–2020.",
      source: "GeoSphere Austria TAWES / SPARTACUS / ÖKS15 (CC BY 4.0)",
    },
    precipitation: {
      title: "Precipitation (INCA / TAWES)",
      shortTitle: "Precipitation",
      what: "Rainfall and snowfall distribution over Austria, capturing wet northern Alpine windward slopes (Stau) versus drier eastern lowlands.",
      why: "Helps visualize flood-prone heavy rain belts as well as drier summer patterns in eastern Austria.",
      howToRead: "Light cyan = light rain; cobalt blue = moderate; deep violet = intense precipitation. In 'Δ Baseline' mode, brown = drier and blue = wetter than 1991–2020.",
      source: "GeoSphere Austria INCA / SPARTACUS / ÖKS15 (CC BY 4.0)",
    },
    aridity_spei: {
      title: "Aridity & Drought (SPEI-3)",
      shortTitle: "Aridity (SPEI)",
      what: "The 3-month drought balance comparing rainfall against heat-driven evaporation (how quickly sun and heat dry out soils and plants).",
      why: "Even when rainfall stays similar, hotter summers cause stronger evaporation—driving agricultural drought in Burgenland, Lower & Upper Austria.",
      howToRead: "Negative brown/amber values (−1 to −2) mean moderate to severe drought; neutral gray = balanced; teal/blue (+1 to +2) = wet surplus.",
      source: "GeoSphere Austria WINFORE / ÖKS15 (CC BY 4.0)",
    },
    snow_snowline: {
      title: "Snowpack & 0 °C Snowline",
      shortTitle: "Snow & Snowline",
      what: "Alpine snow depth across mountain ranges plus a glowing cyan 0 °C contour line showing the freezing / snowline elevation.",
      why: "A rising snowline turns winter snow into rain—reducing natural spring meltwater storage and shortening winter ski seasons below 1,500 m.",
      howToRead: "Bright white/ice-blue marks deep mountain snowpack; the crisp cyan ring traces the exact 0 °C freezing altitude across Austria.",
      source: "GeoSphere Austria SNOWGRID-CL / APCC AAR2 (CC BY 4.0)",
    },
    soil_retention: {
      title: "eBOD Soil Water Retention",
      shortTitle: "Soil Retention",
      what: "Shows how much plant-available rainwater Austrian farm soils can store like a sponge (usable field capacity, nFK in mm) combined with drought risk.",
      why: "Shallow sandy/gravelly soils dry out in days during heatwaves, while deep loamy soils buffer crops far longer without irrigation.",
      howToRead: "Green = low drought risk; yellow = moderate; orange = high; crimson = extreme agricultural soil-moisture stress. Hover any basin for nFK mm.",
      source: "BFW eBOD Digital Soil Map & CORINE Land Cover (CC BY 4.0)",
    },
    hora_flood: {
      title: "HORA Flood Risk Corridors",
      shortTitle: "HORA Floods",
      what: "Major Austrian river floodplains (Danube, Inn, Salzach, Traun, Enns, Mur, Drau, March) showing how warming compresses 100-year flood (HQ100) return periods.",
      why: "Warmer air holds ~7% more moisture per °C, making extreme downpours heavier so a 'once-in-100-years' flood can occur every 45–60 years.",
      howToRead: "Sky blue = near baseline HQ100; blue/violet = moderate compression; magenta = strong flood-frequency intensification (≤HQ40).",
      source: "BMLUK HORA Natural Hazard Zoning & APCC AAR2 (CC BY 4.0)",
      hazardDisclaimer: {
        text: "Educational climate-shift illustration — NOT an official legal flood zone map (Gefahrenzonenplan).",
        officialLabel: "Official HORA Portal (hora.gv.at)",
        officialUrl: "https://www.hora.gv.at/",
      },
    },
    alpine_hazards: {
      title: "EAWS Avalanche & Permafrost",
      shortTitle: "Alpine Hazards",
      what: "Seasonal high-Alpine hazard view: official European EAWS avalanche danger (1–5) in winter/spring, switching to permafrost thaw & rockfall risk in summer/autumn.",
      why: "Melting mountain permafrost acts like thawing glue inside steep rock walls above 2,500–3,000 m, increasing rockfall on trails, huts, and valleys.",
      howToRead: "Uses the official 1–5 EAWS colors: green (1 Low), yellow (2 Moderate), orange (3 Considerable), red (4 High), purple (5 Very High). Switch DJF ↔ JJA to compare seasons.",
      source: "EAWS Alpine Avalanche Services & GeoSphere Permafrost Monitoring",
      hazardDisclaimer: {
        text: "Stylized seasonal climate model — NOT a live avalanche bulletin or backcountry safety advice.",
        officialLabel: "Official Avalanche Bulletin (lawinen.report)",
        officialUrl: "https://lawinen.report/",
      },
    },
    forest_vitality: {
      title: "Forest & Bark-Beetle Risk (BFW)",
      shortTitle: "Forest Vitality",
      what: "Models spruce bark-beetle (Ips typographus) generations per year and tree drought defense across Austria's 12 major timber and protective forest regions.",
      why: "Warm, dry summers let bark beetles breed 2–3 generations per year while weakening spruce resin defense—threatening timber and Alpine avalanche-protection forests.",
      howToRead: "Green = healthy/low stress; lime = moderate; amber = high (2+ generations/yr); dark red = critical outbreak zone. Hover to see the 2-generation altitude ceiling.",
      source: "BFW PHENIPS Model & Austrian Forest Inventory (CC BY 4.0)",
    },
    urban_heat: {
      title: "Urban Heat & Tropical Nights",
      shortTitle: "Urban Heat (UHI)",
      what: "3D columns rising over Austria's 14 largest cities showing nocturnal Urban Heat Island buildup and Tropical Nights where temperatures stay ≥ 20 °C all night.",
      why: "Concrete and asphalt store daytime heat and release it at night, straining sleep, cardiovascular health, and urban cooling infrastructure.",
      howToRead: "Taller, darker crimson columns mean more Tropical Nights per year (40+ nights = extreme urban heat stress). Hover any city tower for UHI °C and hot days.",
      source: "GeoSphere Austria Urban Climate & APCC AAR2 (CC BY 4.0)",
      hazardDisclaimer: {
        text: "Climatological scenario model — NOT an active health or heatwave warning.",
        officialLabel: "Official Heat Warnings (warnungen.zamg.at)",
        officialUrl: "https://warnungen.zamg.at/",
      },
    },
    regional_summary: {
      title: "Bundesländer Climate Scorecard",
      shortTitle: "9 States Summary",
      what: "Official BEV / Statistik Austria boundaries of all 9 Austrian federal states colored by overall climate stress (warming, aridity, and live telemetry).",
      why: "Lets you compare at a glance how differently eastern lowland states (Burgenland, Vienna, Lower Austria) and Alpine states (Tirol, Salzburg) experience climate change.",
      howToRead: "Green = low stress; yellow = moderate; orange = elevated; red = severe. Hover any federal state for its full regional temperature, SPEI, and station summary.",
      source: "BEV / Statistik Austria Verwaltungsgrenzen & ÖKS15 (CC BY 4.0)",
    },
  },
  de: {
    groundwater: {
      title: "Grundwasser & WISA-Grundwasserkörper",
      shortTitle: "Grundwasser",
      what: "Zeigt die aktuellen und projizierten Grundwasserstände in Österreichs wichtigsten Becken (z. B. Welser Heide, Marchfeld, Grazer Feld) sowie 3D-Messbrunnen.",
      why: "Über 99 % des österreichischen Trinkwassers stammen aus Grund- und Quellwasser. Niedrige Stände warnen frühzeitig vor Sommerdürre und Bewässerungsengpässen.",
      howToRead: "Rot/Orange = sehr niedrig bis niedrig; Grün = normal; Blau = hoch. Graue Karstgebiete (z. B. Dachstein, Hochschwab) zeigen Quellsysteme ohne flächige 2D-Interpolation.",
      source: "eHYD / BMLUK, hydro.ooe.gv.at, Tirol & Kärnten (CC BY 4.0)",
    },
    river_gauges: {
      title: "Abfluss & Hochwasserpegel",
      shortTitle: "Flusspegel",
      what: "Aktuelle Durchflussmengen (m³/s), Wasserstände (cm) und offizielle Hochwasser-Warnstufen an über 400 Pegeln an Donau, Inn, Salzach, Traun, Enns, Mur und Drau.",
      why: "Macht sowohl akute Hochwasserwellen (HQ1 bis HQ30+) als auch sommerliches Niedrigwasser für Schifffahrt, Wasserkraft und Ökosysteme sofort sichtbar.",
      howToRead: "Die Punktgröße entspricht der Abflussmenge. Gelb = Niederwasser; Grün = Mittelwasser; Blau = erhöht; Orange/Rot/Violett mit weißem Ring = aktive Hochwasserwarnung (HQ1–HQ30+).",
      source: "eHYD WFS, Land Kärnten & Land Tirol (CC BY 4.0)",
    },
    glaciers_gi5: {
      title: "Österreichische Gletscher (GI1–GI5)",
      shortTitle: "Gletscher",
      what: "Historische Eisflächen der größten Gletscher Österreichs (Pasterze, Gepatschferner, Dachstein u. a.) von 1969–2023 sowie der modellierte Rückgang bis 2100.",
      why: "Gletscher sind Österreichs gefrorene Wasserspeicher für den Sommer – sie speisen Flüsse und Wasserkraftwerke gerade in heißen, trockenen Juli- und Augustwochen.",
      howToRead: "Die hellblauen Eisflächen schrumpfen beim Verschieben des Zeitstrahls. Über die Epochen-Tasten (1969–2023) oder Klimaszenarien lässt sich der Eisverlust direkt verfolgen.",
      source: "Österreichische Gletscherinventare GI1–GI5 / ÖAW & Univ. Innsbruck",
    },
    temperature: {
      title: "Lufttemperatur (Höhenprofil)",
      shortTitle: "Temperatur",
      what: "Flächendeckende, 1 km genau ans 3D-Relief angepasste Lufttemperatur für Täler und Alpengipfel – aus Live-TAWES-Stationen oder Klimaprojektionen 1961–2100.",
      why: "Österreich erwärmt sich fast doppelt so stark wie der globale Durchschnitt – das verschiebt Vegetationszeiten, Schneefallgrenzen und Hitzebelastung deutlich.",
      howToRead: "Dunkelblau = frostige Gipfel; Grün = milde Täler; Orange/Rot = heiße Niederungen. Mit „Δ Basis“ sehen Sie die direkte Abweichung gegenüber 1991–2020.",
      source: "GeoSphere Austria TAWES / SPARTACUS / ÖKS15 (CC BY 4.0)",
    },
    precipitation: {
      title: "Niederschlag (INCA / TAWES)",
      shortTitle: "Niederschlag",
      what: "Verteilung von Regen und Schnee über Österreich – inklusive feuchter Nordstau-Gebiete an den Alpen im Vergleich zum trockeneren Osten.",
      why: "Zeigt sowohl starkregengefährdete Regionen als auch den Rückgang sommerlicher Niederschläge im pannonischen Raum.",
      howToRead: "Hellblau = leichter Niederschlag; Mittelblau = mäßig; Violett = starker Niederschlag. Im Modus „Δ Basis“ bedeutet Braun trockener und Blau feuchter als 1991–2020.",
      source: "GeoSphere Austria INCA / SPARTACUS / ÖKS15 (CC BY 4.0)",
    },
    aridity_spei: {
      title: "Trockenheit & Dürre (SPEI-3)",
      shortTitle: "Trockenheit (SPEI)",
      what: "3-Monats-Wasserbilanz aus Niederschlag minus hitzebedingter Verdunstung – misst, wie stark Böden und Pflanzen aktuell oder künftig austrocknen.",
      why: "Selbst bei gleichem Regen trocknen heißere Sommer Böden deutlich rascher aus – ein zentraler Faktor für Landwirtschaft im Burgenland, in NÖ und OÖ.",
      howToRead: "Negative braune/orange Werte (−1 bis −2) zeigen mäßige bis schwere Dürre; neutrales Grau = ausgeglichen; Türkis/Blau (+1 bis +2) = feuchter Überschuss.",
      source: "GeoSphere Austria WINFORE / ÖKS15 (CC BY 4.0)",
    },
    snow_snowline: {
      title: "Schneedecke & 0 °C-Schneegrenze",
      shortTitle: "Schnee & 0 °C-Linie",
      what: "Alpine Schneehöhe über den Gebirgszügen inklusive leuchtend türkiser 0 °C-Höhenlinie für die aktuelle bzw. künftige Frost- und Schneefallgrenze.",
      why: "Eine steigende Schneegrenze macht aus Winterschnee Regen – das verringert den Frühjahrsspeicher und verkürzt die Skisaison unterhalb von 1.500 m.",
      howToRead: "Weiß/Eisblau zeigt tiefe Schneedecken im Gebirge; die leuchtende türkise Konturlinie markiert exakt die 0 °C-Höhenlage über ganz Österreich.",
      source: "GeoSphere Austria SNOWGRID-CL / APCC AAR2 (CC BY 4.0)",
    },
    soil_retention: {
      title: "Bodenwasserspeicher (eBOD)",
      shortTitle: "Bodenspeicher",
      what: "Zeigt, wie viel pflanzenverfügbares Regenwasser Österreichs Ackerböden wie ein Schwamm speichern können (nutzbare Feldkapazität nFK in mm) samt Dürrerisiko.",
      why: "Flachgründige Schotter- und Sandböden trocknen bei Hitzewellen binnen Tagen aus, während tiefgründige Lehmböden Ernten deutlich länger puffern.",
      howToRead: "Grün = geringes Risiko; Gelb = mäßig; Orange = hoch; Dunkelrot = extremer Boden-Trockenstress. Beim Überfahren erscheinen Bodentyp und nFK in mm.",
      source: "BFW eBOD Digitale Bodenkarte & CORINE Landbedeckung (CC BY 4.0)",
    },
    hora_flood: {
      title: "Hochwasserrisiko-Korridore (HORA)",
      shortTitle: "HORA-Hochwasser",
      what: "Zentrale Flusskorridore (Donau, Inn, Salzach, Traun, Enns, Mur, Drau, March) und wie stark der Klimawandel ein 100-jährliches Hochwasser (HQ100) häufiger macht.",
      why: "Wärmere Luft speichert ca. 7 % mehr Feuchtigkeit pro °C – Starkregen fällt intensiver aus, sodass ein früheres „Jahrhunderthochwasser“ öfter alle 45–60 Jahre auftritt.",
      howToRead: "Hellblau = nahe HQ100-Referenz; Blau/Violett = deutliche Verkürzung der Wiederkehrzeit; Magenta = starke Verschärfung (≤HQ40).",
      source: "BMLUK HORA Naturgefahrenzonierung & APCC AAR2 (CC BY 4.0)",
      hazardDisclaimer: {
        text: "Vereinfachte Klimamodell-Illustration — KEIN amtlicher Gefahrenzonenplan und keine Grundstücksbewertung.",
        officialLabel: "Offizielles HORA-Portal (hora.gv.at)",
        officialUrl: "https://www.hora.gv.at/",
      },
    },
    alpine_hazards: {
      title: "Lawinen & Permafrost (EAWS)",
      shortTitle: "Alpingefahren",
      what: "Saisonale Naturgefahren im Hochgebirge: Europäische EAWS-Lawinengefahrenstufen (1–5) im Winter/Frühling sowie Permafrost-Auftauen & Steinschlag im Sommer/Herbst.",
      why: "Schmelzender Permafrost wirkt wie auftauender „Kitt“ in steilen Felswänden über 2.500–3.000 m und erhöht das Risiko für Felsstürze auf Wege, Hütten und Täler.",
      howToRead: "Offizielle EAWS-Farbskala 1–5: Grün (1 Gering), Gelb (2 Mäßig), Orange (3 Erheblich), Rot (4 Groß), Violett (5 Sehr Groß). Wechseln Sie DJF ↔ JJA für Winter vs. Sommer.",
      source: "EAWS Lawinenwarndienste & GeoSphere Permafrost-Monitoring",
      hazardDisclaimer: {
        text: "Saisonale Modell-Illustration — KEIN amtlicher Lawinenlagebericht für Tourenplanung.",
        officialLabel: "Amtlicher Lawinenwarndienst (lawinen.report)",
        officialUrl: "https://lawinen.report/",
      },
    },
    forest_vitality: {
      title: "Waldvitalität & Borkenkäfer (BFW)",
      shortTitle: "Wald & Borkenkäfer",
      what: "Modelliert die jährlichen Buchdrucker-Generationen (Ips typographus) und die Trockenheits-Abwehrkraft der Fichte in Österreichs 12 wichtigsten Waldregionen.",
      why: "Heiße, trockene Sommer ermöglichen 2–3 Käfergenerationen pro Jahr und schwächen die Harzabwehr – das bedroht Nutzholz wie auch alpine Schutzwälder.",
      howToRead: "Grün = vital/geringes Risiko; Limette = mäßig; Orange = hoch (2+ Generationen/Jahr); Dunkelrot = kritische Befallszone. Hover zeigt die 2-Generationen-Höhengrenze.",
      source: "BFW PHENIPS-Modell & Österreichische Waldinventur (CC BY 4.0)",
    },
    urban_heat: {
      title: "Städtische Hitzeinseln & Tropennächte",
      shortTitle: "Stadthitze (UHI)",
      what: "3D-Säulen über Österreichs 14 größten Städten zeigen den nächtlichen Hitzeinsel-Effekt (UHI) und die Zahl der Tropennächte, in denen es nachts nicht unter 20 °C abkühlt.",
      why: "Beton und Asphalt speichern Tageshitze und strahlen sie nachts ab – das belastet Schlafqualität, Herz-Kreislauf-Gesundheit und städtische Infrastruktur.",
      howToRead: "Je höher und dunkler rot die 3D-Säule, desto mehr Tropennächte pro Jahr (40+ Nächte = extreme Hitzebelastung). Hover zeigt UHI-Zuschlag in °C und Hitzetage.",
      source: "GeoSphere Austria Stadtklima & APCC AAR2 (CC BY 4.0)",
      hazardDisclaimer: {
        text: "Klimaszenario-Modell — KEINE aktuelle akute Hitzewarnung.",
        officialLabel: "Amtliche Wetterwarnungen (warnungen.zamg.at)",
        officialUrl: "https://warnungen.zamg.at/",
      },
    },
    regional_summary: {
      title: "Bundesländer-Klimabilanz",
      shortTitle: "9 Bundesländer",
      what: "Offizielle Grenzen aller 9 österreichischen Bundesländer (BEV / Statistik Austria), eingefärbt nach gesamter Klimabelastung aus Erwärmung, Dürre und Messnetz.",
      why: "Ermöglicht den direkten Vergleich zwischen dem trockeneren pannonischen Osten (Burgenland, Wien, NÖ) und den hochalpinen Bundesländern (Tirol, Salzburg).",
      howToRead: "Grün = geringe Belastung; Gelb = mäßig; Orange = erhöht; Rot = stark. Beim Überfahren erscheinen mittlere Temperatur, ΔT, SPEI-3 und aktive Stationen je Bundesland.",
      source: "BEV / Statistik Austria Verwaltungsgrenzen & ÖKS15 (CC BY 4.0)",
    },
  },
};

export interface UiStrings {
  appSubtitle: string;
  searchPlaceholder: string;
  noPlacesFound: string;
  syncing: string;
  standaloneMap: string;
  compare: string;
  sectorLab: string;
  dataSources: string;
  controls: string;
  controlsHeader: string;
  overlaysHeading: string;
  syncLive: string;
  syncingShort: string;
  liveStationsNote: (count: number) => string;
  opacity: string;
  glacierEpochLabel: string;
  basemapHeading: string;
  reliefHeading: string;
  enabled: string;
  elevationExaggeration: string;
  austriaBorderMask: string;
  adminBordersToggle: string;
  overlayLabelsToggle: string;
  viewpointsHeading: string;
  clickToInspectHint: string;
  moveCursorOverAustria: string;
  sourcesAndLicense: string;
  elevationLabel: string;
  liveAustria: string;
  historicalArchive: string;
  climateProjection: string;
  deltaBaseline: string;
  methodologyTooltip: string;
  rightPaneTitle: string;
  quickPresets: string;
  exitCompare: string;
  whatShows: string;
  whyMatters: string;
  howToRead: string;
  dataSourceLabel: string;
  switchToLight: string;
  switchToDark: string;
  legalFooterBtn: string;
  brandTitle: string;
  provenanceLabels: Record<string, string>;
  dataTierLabels: Record<DataHonestyTier, { short: string; full: string }>;
  seasons: Record<"annual" | "winter" | "spring" | "summer" | "autumn", { short: string; full: string }>;
  sectorLabTitle: string;
  sectorLabSubtitle: string;
  adaptationLeverLabel: string;
  adaptationBaseline: string;
  adaptationModerate: string;
  adaptationHigh: string;
  hydroTab: string;
  snowmakingTab: string;
  agriTab: string;
  hydroShiftCard: string;
  snowmakingCard: string;
  agriDeficitCard: string;
  exportJson: string;
  done: string;
  flyBtn: string;
  systemHealthTitle: string;
  systemHealthSubtitle: string;
  syncAllProviders: string;
  refresh: string;
  inspectorTrajectory: string;
  inspectorLocalShift: (year: number) => string;
  inspectorShare: string;
  inspectorCopied: string;
  inspectorNearestStations: string;
  inspectorExportLabel: string;
  inspectorSnowline: string;
  inspectorMetricTemp: string;
  inspectorMetricPrecip: string;
  leftPanePrefix: string;
  rightPanePrefix: string;
  historicalSeries: string;
}

export const UI_STRINGS: Record<AppLanguage, UiStrings> = {
  en: {
    brandTitle: "KlimaAtlas 3D",
    appSubtitle: "Austria · 3D Climate Twin",
    searchPlaceholder: "Search Austria (e.g. Großglockner, Grieskirchen, Marchfeld)...",
    noPlacesFound: "No matching Austrian places found.",
    syncing: "Syncing...",
    standaloneMap: "Standalone Map",
    compare: "Compare",
    sectorLab: "Sector Lab",
    dataSources: "Data Sources",
    controls: "Controls",
    controlsHeader: "Climate Layers & Terrain",
    overlaysHeading: "3D Climate Overlays",
    syncLive: "Sync Live",
    syncingShort: "Syncing...",
    liveStationsNote: (n) => `${n} live Austrian stations loaded across GeoSphere, eHYD & Länder.`,
    opacity: "Opacity",
    glacierEpochLabel: "Glacier Inventory Epoch (GI1–GI5)",
    basemapHeading: "Austrian Basemap (basemap.at)",
    reliefHeading: "3D Alpine Relief",
    enabled: "Enabled",
    elevationExaggeration: "Elevation Exaggeration",
    austriaBorderMask: "Austrian Border & Focus Mask",
    adminBordersToggle: "Bundesländer & Bezirke Borders",
    overlayLabelsToggle: "Place & Road Labels Overlay",
    viewpointsHeading: "Alpine & Climate Viewpoints",
    clickToInspectHint: "Click anywhere in Austria to inspect 1961–2100 trends",
    moveCursorOverAustria: "Move cursor over Austria",
    sourcesAndLicense: "Sources & CC BY 4.0",
    elevationLabel: "Elevation",
    liveAustria: "LIVE AUSTRIA",
    historicalArchive: "HISTORICAL ARCHIVE",
    climateProjection: "CLIMATE PROJECTION",
    deltaBaseline: "Δ Baseline",
    methodologyTooltip: "ÖKS15 / APCC AAR2 Methodology & Caveats",
    rightPaneTitle: "Right Pane (B)",
    quickPresets: "Quick presets…",
    exitCompare: "Exit compare mode",
    whatShows: "What this shows",
    whyMatters: "Why it matters",
    howToRead: "How to read it",
    dataSourceLabel: "Source",
    switchToLight: "Switch to Light Theme",
    switchToDark: "Switch to Dark Theme",
    legalFooterBtn: "Imprint · Privacy · Disclaimer",
    provenanceLabels: {
      Observed: "Observed",
      Reanalysis: "Reanalysis",
      Derived: "Derived",
      Modeled: "Modeled",
      Projected: "Projected",
    },
    dataTierLabels: {
      live_observed: { short: "Live Data", full: "Live Observed Stations" },
      official_geodata: { short: "Official Data", full: "Official Geodata" },
      simplified_model: { short: "Climate Model", full: "Simplified Climate Model" },
    },
    seasons: {
      annual: { short: "Yr", full: "Annual Mean" },
      winter: { short: "DJF", full: "Winter (Dec–Feb)" },
      spring: { short: "MAM", full: "Spring (Mar–May)" },
      summer: { short: "JJA", full: "Summer (Jun–Aug)" },
      autumn: { short: "SON", full: "Autumn (Sep–Nov)" },
    },
    sectorLabTitle: "Austria Climate Adaptation & Sector Lab",
    sectorLabSubtitle:
      "Hydropower runoff shifts, Alpine snowmaking reliability & agricultural irrigation deficits",
    adaptationLeverLabel: "“What-If” Adaptation Investment Lever",
    adaptationBaseline: "Baseline / No New Policy",
    adaptationModerate: "Moderate Sector Adaptation",
    adaptationHigh: "High Pumped-Storage + Drip + Snow Tech",
    hydroTab: "Hydropower (8 Systems)",
    snowmakingTab: "Alpine Snowmaking (8 Ski Areas)",
    agriTab: "Agriculture & Irrigation (7 Basins)",
    hydroShiftCard: "Hydropower Shift",
    snowmakingCard: "Ski Snowmaking",
    agriDeficitCard: "Agri Deficit",
    exportJson: "Export JSON",
    done: "Done",
    flyBtn: "Fly",
    systemHealthTitle: "System Health & Live Data Freshness",
    systemHealthSubtitle:
      "Real-time Austrian OGD ingestion pipeline status, circuit breakers & storage telemetry",
    syncAllProviders: "Sync All Providers",
    refresh: "Refresh",
    inspectorTrajectory: "1961–2100 Trajectory (P10–P90)",
    inspectorLocalShift: (y) => `Local Climate Shift (${y} vs 1991–2020)`,
    inspectorShare: "Share",
    inspectorCopied: "Copied",
    inspectorNearestStations: "Nearest Live Monitoring Stations",
    inspectorExportLabel: "CC BY 4.0 Open Data Export",
    inspectorSnowline: "0 °C Line",
    inspectorMetricTemp: "Temp",
    inspectorMetricPrecip: "Precip %",
    leftPanePrefix: "LEFT",
    rightPanePrefix: "RIGHT",
    historicalSeries: "Historical",
  },
  de: {
    brandTitle: "KlimaAtlas 3D",
    appSubtitle: "Österreich · Klimazwilling",
    searchPlaceholder: "Österreich durchsuchen (z. B. Großglockner, Grieskirchen, Marchfeld)...",
    noPlacesFound: "Keine passenden Orte in Österreich gefunden.",
    syncing: "Synchronisiere...",
    standaloneMap: "Kartenmodus",
    compare: "Vergleich",
    sectorLab: "Sektor-Labor",
    dataSources: "Datenquellen",
    controls: "Steuerung",
    controlsHeader: "Klima-Ebenen & Relief",
    overlaysHeading: "3D-Klima-Ebenen",
    syncLive: "Live laden",
    syncingShort: "Lädt...",
    liveStationsNote: (n) =>
      `${n} Live-Messstationen aus GeoSphere, eHYD & den Bundesländern aktiv.`,
    opacity: "Deckkraft",
    glacierEpochLabel: "Gletscherinventar-Epoche (GI1–GI5)",
    basemapHeading: "Österreich-Grundkarte (basemap.at)",
    reliefHeading: "3D-Alpenrelief",
    enabled: "Aktiv",
    elevationExaggeration: "Höhenüberhöhung",
    austriaBorderMask: "Staatsgrenze & Fokusmaske",
    adminBordersToggle: "Bundesländer- & Bezirksgrenzen",
    overlayLabelsToggle: "Orts- & Straßenbeschriftung",
    viewpointsHeading: "Alpen- & Klima-Ansichten",
    clickToInspectHint: "Klicken Sie überall in Österreich für 1961–2100 Trends",
    moveCursorOverAustria: "Maus über Österreich bewegen",
    sourcesAndLicense: "Quellen & CC BY 4.0",
    elevationLabel: "Höhenmodell",
    liveAustria: "LIVE ÖSTERREICH",
    historicalArchive: "HISTORISCHES ARCHIV",
    climateProjection: "KLIMAPROJEKTION",
    deltaBaseline: "Δ Basis",
    methodologyTooltip: "ÖKS15 / APCC AAR2 Methodik & Hinweise",
    rightPaneTitle: "Rechte Ansicht (B)",
    quickPresets: "Schnellauswahl…",
    exitCompare: "Vergleich beenden",
    whatShows: "Was zeigt diese Ebene?",
    whyMatters: "Warum ist das wichtig?",
    howToRead: "So liest man die Karte",
    dataSourceLabel: "Datenquelle",
    switchToLight: "Zum hellen Design wechseln",
    switchToDark: "Zum dunklen Design wechseln",
    legalFooterBtn: "Impressum · Datenschutz · Haftung",
    provenanceLabels: {
      Observed: "Messwert",
      Reanalysis: "Reanalyse",
      Derived: "Abgeleitet",
      Modeled: "Modelliert",
      Projected: "Prognose",
    },
    dataTierLabels: {
      live_observed: { short: "Live-Daten", full: "Live Messdaten" },
      official_geodata: { short: "Offiz. Geodaten", full: "Offizielle Geodaten" },
      simplified_model: { short: "Klimamodell", full: "Vereinfachtes Klimamodell" },
    },
    seasons: {
      annual: { short: "Jahr", full: "Jahresmittel" },
      winter: { short: "DJF", full: "Winter (Dez–Feb)" },
      spring: { short: "MAM", full: "Frühling (Mär–Mai)" },
      summer: { short: "JJA", full: "Sommer (Jun–Aug)" },
      autumn: { short: "SON", full: "Herbst (Sep–Nov)" },
    },
    sectorLabTitle: "Österreich Klimaanpassungs- & Sektor-Labor",
    sectorLabSubtitle:
      "Wasserkraft-Abflussänderungen, Beschneiungssicherheit & landwirtschaftliches Bewässerungsdefizit",
    adaptationLeverLabel: "„Was-wäre-wenn“ Anpassungsinvestition",
    adaptationBaseline: "Referenz / Ohne Zusatzmaßnahmen",
    adaptationModerate: "Mittlere Sektor-Anpassung",
    adaptationHigh: "Hohe Anpassung (Pumpspeicher + Tröpfchen + Schneetechnik)",
    hydroTab: "Wasserkraft (8 Systeme)",
    snowmakingTab: "Beschneiung (8 Skigebiete)",
    agriTab: "Landwirtschaft (7 Regionen)",
    hydroShiftCard: "Wasserkraft Δ",
    snowmakingCard: "Beschneiung",
    agriDeficitCard: "Bewässerung",
    exportJson: "JSON exportieren",
    done: "Fertig",
    flyBtn: "Anfliegen",
    systemHealthTitle: "Systemstatus & Live-Datenaktualität",
    systemHealthSubtitle:
      "Echtzeit-Status der österreichischen OGD-Schnittstellen, Circuit Breaker & Speicher",
    syncAllProviders: "Alle Dienste laden",
    refresh: "Aktualisieren",
    inspectorTrajectory: "Verlauf 1961–2100 (P10–P90)",
    inspectorLocalShift: (y) => `Lokale Klimaänderung (${y} ggü. 1991–2020)`,
    inspectorShare: "Teilen",
    inspectorCopied: "Kopiert",
    inspectorNearestStations: "Nächste Live-Messstationen",
    inspectorExportLabel: "CC BY 4.0 Open-Data-Export",
    inspectorSnowline: "0 °C-Grenze",
    inspectorMetricTemp: "Temp",
    inspectorMetricPrecip: "Nieders. %",
    leftPanePrefix: "LINKS",
    rightPanePrefix: "RECHTS",
    historicalSeries: "Historisch",
  },
};

export function useT() {
  return UI_STRINGS;
}
