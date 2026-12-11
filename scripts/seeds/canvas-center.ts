import type { SeedTopic } from "../seed-data.js";

export const canvasCenter: [string, string, SeedTopic[]] = [
  "Vox Map Explainers",
  "canvas_center",
  [
    {
      title: "Taiwan Strait — The $10 Trillion Chip Chokepoint",
      research_context:
        "92% of the world's most advanced sub-5nm AI microchips come from one island smaller than Maryland: Taiwan, sitting 100 miles off China's coast. Inside Hsinchu, TSMC fabricates the silicon powering Nvidia GPUs, iPhones, and frontier AI models. Shipping corridors carry those wafers across the Pacific to Silicon Valley, Tokyo, and Seoul. Bloomberg Economics estimates a blockade of the Taiwan Strait would wipe out $10 trillion — 10% of global GDP — almost overnight. Bounds: Strait (108..134E, 14..34N), Hsinchu (118.2..124.2E, 22.4..26.8N), Pacific (75..290E, -24..72N). Archival subjects: TSMC semiconductor fab, 300mm silicon wafer, Pacific container ship.",
    },
    {
      title: "Strait of Hormuz — The 21-Mile Oil Chokepoint",
      research_context:
        "20% of the world's petroleum and liquefied natural gas squeezes through the Strait of Hormuz between Iran and Oman — a shipping lane just 21 miles wide at its narrowest navigable point, roughly the length of Manhattan. Roughly 20 million barrels of crude pass daily toward global energy terminals in Asia and Europe. Any closure would send oil past $150 a barrel and freeze global energy trade. Bounds: Gulf (44..66E, 18..34N), Hormuz zoom (53.5..58.5E, 24.5..28.0N), Global tankers (25..150E, -10..55N). Archival subjects: Oil supertanker aerial, Persian Gulf refinery, global energy terminal.",
    },
    {
      title: "Suez Canal — How One Ship Froze $9.6 Billion a Day",
      research_context:
        "In March 2021, a single 400-meter container ship, Ever Given, turned sideways inside Egypt's 200-meter Suez Canal trench and halted 12% of world trade for six days. Without the canal, ships between Europe and Asia must detour 6,000 miles and add 10 days around South Africa's Cape of Good Hope. Over 422 vessels stacked up, costing $400 million every hour — $9.6 billion a day. Bounds: Egypt/Red Sea (24..44E, 22..36N), Canal zoom (31.8..33.1E, 29.6..31.4N), Cape detour (-25..80E, -42..55N). Archival subjects: Suez Canal aerial, container ship bow, port cranes.",
    },
    {
      title: "Undersea Cables — 99% of the Internet on Ocean-Floor Glass",
      research_context:
        "Satellites carry less than 1% of international internet traffic — 99% travels through roughly 500 fiber-optic cables resting on the ocean floor, each barely wider than a garden hose. Dense bundles squeeze through narrow underwater chokepoints like the Red Sea and Luzon Strait. Every day, $10 trillion in global financial transfers rides through these glass fibers beneath the Atlantic and Pacific. Bounds: North Atlantic (-85..15E, 20..65N), Red Sea choke (30..55E, 8..32N), Global (-140..160E, -45..65N). Archival subjects: Subsea fiber optic cable, cable laying ship, server rack data center.",
    },
    {
      title: "Panama Canal — The Drought Breaking Global Shipping",
      research_context:
        "Every cargo ship crossing the Panama Canal burns 50 million gallons of fresh water to lift through the Miraflores locks — and Gatun Lake, the rainforest reservoir feeding the canal, has dropped to historic lows during severe drought. Because 5% of global maritime trade relies on this 50-mile shortcut between the Atlantic and Pacific, authorities slashed daily crossings by nearly 40%, forcing $270 billion in annual cargo to queue or detour around Cape Horn. Bounds: Central America (-92..-68E, 2..18N), Gatun Lake (-80.5..-79.0E, 8.7..9.6N), Americas (-130..-45E, -45..50N).",
    },
    {
      title: "Strait of Malacca — The 1.7-Mile Maritime Bottleneck",
      research_context:
        "80% of China's imported oil and a third of all seaborne trade passes through the Strait of Malacca between Indonesia and Malaysia, narrowing to a 1.7-mile channel beside Singapore. More than 90,000 vessels thread this shallow corridor every year, making it the busiest shipping bottleneck on Earth. Bounds: SE Asia (90..120E, -6..18N), Singapore Strait zoom (101.5..105.5E, 0.2..3.0N). Archival subjects: Singapore Strait anchored ships, Port of Singapore cranes, refinery aerial.",
    },
    {
      title: "Greenland — Why Superpowers Want a Frozen Island",
      research_context:
        "Beneath two miles of melting Arctic ice on Greenland sits the shortest great-circle missile path between North America and Eurasia, the US Pituffik radar base, and roughly 1.5 million tons of untapped rare earth oxides — nearly a quarter of known global deposits. As Arctic sea ice retreats, Greenland guards the GIUK naval gap between Greenland, Iceland, and the UK. Bounds: Arctic/North Atlantic (-75..20E, 52..82N), GIUK Gap (-45..15E, 55..75N).",
    },
    {
      title: "Red Sea Chokepoint — How Cheap Drones Rerouted Trade",
      research_context:
        "At the southern mouth of the Red Sea, the Bab el-Mandeb Strait narrows to 18 miles between Yemen and Djibouti. Starting in late 2023, $20,000 aerial drones forced billion-dollar container ships to abandon the Suez route and sail an extra 4,000 miles around southern Africa. Container transit through the strait plunged 65% and spot shipping rates tripled in 60 days. Bounds: Red Sea (30..58E, 6..32N), Bab el-Mandeb zoom (41..46E, 11..15N).",
    },
    {
      title: "ASML Veldhoven — One Dutch Town Controlling All AI",
      research_context:
        "Every leading-edge microchip on Earth requires a $380 million extreme ultraviolet lithography machine built by one company, ASML, in the quiet Dutch town of Veldhoven. Each machine packs 100,000 precision parts, fires 50,000 laser pulses per second at droplets of molten tin, and ships in three Boeing 747 cargo jets to Taiwan, Korea, and the US — a 100% global monopoly with zero competitors. Bounds: Benelux/Europe (-4..14E, 47..56N), Netherlands zoom (3.5..7.0E, 50.6..52.4N).",
    },
    {
      title: "Lithium Triangle — The Desert Powering Every EV Battery",
      research_context:
        "Over 56% of the world's identified lithium sits beneath three high-altitude Andean salt flats where Chile, Bolivia, and Argentina meet — led by Chile's Salar de Atacama. Solar evaporation ponds pump mineral-rich brine from beneath the desert crust to feed global EV battery gigafactories across East Asia, Europe, and North America. Bounds: Andes (-80..-55E, -35..-10N), Salar de Atacama zoom (-70..-66E, -25..-21N).",
    },
    {
      title: "The Darien Gap — 66 Miles Breaking the Americas",
      research_context:
        "The Pan-American Highway stretches 19,000 miles from Prudhoe Bay, Alaska to Ushuaia, Argentina — except for a single 66-mile break of roadless swamp and dense jungle between Panama and Colombia called the Darien Gap. No paved road has ever crossed it, severing overland freight between North and South America. Bounds: Darien (-82..-74E, 5..12N).",
    },
    {
      title: "Bosporus Strait — How 700 Meters Locks the Black Sea",
      research_context:
        "Every warship, grain bulk carrier, and oil tanker leaving Ukraine, Romania, or Russia's Black Sea ports must squeeze through the Bosporus — a winding 19-mile waterway bisecting Istanbul that narrows to just 700 meters wide. Under the 1936 Montreux Convention, Turkey holds sovereign control over naval passage between the Black Sea and the Mediterranean. Bounds: Bosporus/Black Sea (26..34E, 39..44N).",
    },
    {
      title: "Svalbard Seed Vault — The Bunker 800 Miles From the Pole",
      research_context:
        "Buried 400 feet inside a frozen sandstone mountain on Norway's Spitsbergen island, 800 miles from the North Pole, the Svalbard Global Seed Vault safeguards over 1.2 million duplicate crop seed samples from nearly every nation on Earth. Permafrost keeps the vault naturally cold even if external power fails. Bounds: Svalbard/Arctic (5..35E, 74..81N).",
    },
    {
      title: "Singapore — How One City Grew 25% Larger With Sand",
      research_context:
        "Since independence in 1965, the island city-state of Singapore has expanded its total land area by roughly 25% — from 581 to over 730 square kilometers — by importing hundreds of millions of tons of sand to build ports, airports, and financial districts out into the sea. Bounds: Singapore Strait (102..106E, 0..3N).",
    },
    {
      title: "Kaliningrad — Russia's Armed Outpost Inside NATO",
      research_context:
        "Separated from mainland Russia by over 200 miles, the Baltic port of Kaliningrad sits wedged between Poland and Lithuania — surrounded by NATO territory. Home to Russia's Baltic Fleet headquarters and short-range missile batteries, the 5,800-square-mile exclave turns the narrow Suwalki Gap on its border into Europe's most sensitive strategic pinch point. Bounds: Baltic/Kaliningrad (16..26E, 52..57N).",
    },
    {
      title: "The Nile & GERD Dam — One Dam Above 100 Million People",
      research_context:
        "Over 95% of Egypt's 110 million people live along the Nile ribbon, which gets 85% of its water from Ethiopia's Blue Nile highlands. Now Ethiopia's Grand Ethiopian Renaissance Dam — Africa's largest hydroelectric project at 5,150 megawatts — holds up to 74 billion cubic meters of water upstream, turning a single river basin into a high-stakes geopolitical flashpoint. Bounds: Nile Basin (26..44E, 4..32N).",
    },
    {
      title: "Chernobyl Exclusion Zone — Europe's 1,000-Square-Mile Ghost Forest",
      research_context:
        "Following the 1986 Reactor 4 meltdown in northern Ukraine, authorities evacuated a 1,000-square-mile Exclusion Zone across the Ukraine-Belarus border. Decades without human farming turned abandoned towns like Pripyat into an unintended wildlife sanctuary inside Europe's largest radioactive containment perimeter. Bounds: Northern Ukraine/Belarus (27..33E, 49..53N).",
    },
    {
      title: "Colorado River — One Shrinking River Feeding 40 Million People",
      research_context:
        "Stretching 1,450 miles from the Rocky Mountains to the Gulf of California, the Colorado River supplies drinking water to 40 million people across 7 US states and irrigates 5.5 million acres of farmland. Decades of overuse and aridification have drained Lakes Mead and Powell to roughly a third of capacity, leaving the river dry before it reaches the sea. Bounds: US Southwest (-120..-104E, 30..43N).",
    },
  ],
];
