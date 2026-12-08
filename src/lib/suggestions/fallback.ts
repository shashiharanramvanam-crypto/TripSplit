import type { StopSuggestion, TravelMode } from '../../types/trip.ts';

interface CuratedStopGuide {
  placesToVisit: string[];
  localFood: string[];
  travelTip: string;
}

const CURATED_GUIDES: Record<string, CuratedStopGuide> = {
  delhi: {
    placesToVisit: [
      'Humayun’s Tomb & Sunder Nursery',
      'Old Delhi Chandni Chowk Heritage Walk',
      'Qutub Minar & Mehrauli Archaeological Park',
      'India Gate & Kartavya Path',
    ],
    localFood: [
      'Paranthe Wali Gali stuffed parathas',
      'Old Delhi Chole Bhature & Lassi',
      'Karim’s Mughlai kebabs near Jama Masjid',
    ],
    travelTip:
      'Use Delhi Metro to bypass peak-hour traffic when heading to New Delhi Railway Station; arrive 30 minutes early for Shatabdi boarding.',
  },
  jaipur: {
    placesToVisit: [
      'Amber Fort & Panna Meena ka Kund stepwell',
      'Hawa Mahal & City Palace complex',
      'Nahargarh Fort sunset overlook',
      'Jantar Mantar astronomical observatory',
    ],
    localFood: [
      'Rawat Mishthan Bhandar Pyaaz Kachori',
      'Dal Baati Churma at Chokhi Dhani or LMB',
      'Masala Chai in kulhad at Tapri Central',
    ],
    travelTip:
      'Start Amber Fort by 8:30 AM to beat tour buses and midday sun. Buy the composite tourist ticket to save across 5 monuments.',
  },
  ajmer: {
    placesToVisit: [
      'Ajmer Sharif Dargah',
      'Ana Sagar Lake & Daulat Bagh promenade',
      'Adhai Din Ka Jhonpra historic mosque',
      'Taragarh Fort hilltop viewpoint',
    ],
    localFood: [
      'Ajmer’s famous Kadhi Kachori',
      'Sohan Halwa near Dargah Bazaar',
      'Malpua and Rabri from local sweet shops',
    ],
    travelTip:
      'Ajmer makes an ideal 4–5 hour stopover before Pushkar; keep cab luggage locked in the trunk and use e-rickshaws into the old bazaar.',
  },
  pushkar: {
    placesToVisit: [
      'Pushkar Lake & 52 Ghats (evening aarti)',
      'Brahma Temple',
      'Savitri Mata Temple ropeway or sunrise trek',
      'Pushkar Main Bazaar & rooftop cafés',
    ],
    localFood: [
      'Malpua with warm saffron Rabri',
      'Wood-fired falafel & laffa wraps at rooftop cafés',
      'Rajasthani Mirchi Vada & Kesar Lassi',
    ],
    travelTip:
      'Rent scooters near the bus stand for easy movement to Savitri hill and desert camps; note that Pushkar is a strictly vegetarian town.',
  },
  udaipur: {
    placesToVisit: [
      'City Palace & Crystal Gallery',
      'Lake Pichola sunset boat ride past Jag Mandir',
      'Ambrai Ghat & Gangaur Ghat walk',
      'Sajjangarh (Monsoon Palace) panoramic view',
    ],
    localFood: [
      'Rajasthani Thali at Natraj Dining Hall',
      'Lakeside dinner at Ambrai Restaurant',
      'JMB Poha, Jalebi & Mirchi Bada for breakfast',
    ],
    travelTip:
      'Book the 4:30 PM Lake Pichola boat slot from Rameshwar Ghat for golden-hour views of the Lake Palace and City Palace.',
  },
  goa: {
    placesToVisit: [
      'Fontainhas Latin Quarter in Panaji',
      'Chapora Fort & Vagator coastline',
      'Palolem & Agonda beaches in South Goa',
      'Basilica of Bom Jesus in Old Goa',
    ],
    localFood: [
      'Goan Fish Curry Rice & Recheado Mackerel',
      'Prawn Balchão & Bebinca dessert',
      'Poi bread with chorizo or bhaji pav',
    ],
    travelTip:
      'Rent scooters or a self-drive car upfront since app-based cabs are limited; keep physical driving licenses handy at state checkpoints.',
  },
  manali: {
    placesToVisit: [
      'Old Manali cafés & Manu Temple lane',
      'Solang Valley & Atal Tunnel drive to Sissu',
      'Hadimba Devi cedar forest temple',
      'Jogini Waterfall morning trail',
    ],
    localFood: [
      'Himachali Siddu with ghee & walnut chutney',
      'Fresh river trout grill in Old Manali',
      'Tibetan Thukpa & steamed momos on Mall Road',
    ],
    travelTip:
      'Leave for Atal Tunnel and Sissu before 8:00 AM to avoid highway bottlenecks and afternoon mountain weather shifts.',
  },
  mumbai: {
    placesToVisit: [
      'Gateway of India & Colaba Causeway',
      'Marine Drive sunset promenade',
      'Kala Ghoda art precinct & CSMVS Museum',
      'Bandra Bandstand & Mount Mary steps',
    ],
    localFood: [
      'Vada Pav & Cutting Chai at local stalls',
      'Irani café Bun Maska & Berry Pulao',
      'Bombil Fry & Sol Kadhi coastal thali',
    ],
    travelTip:
      'Group South Mumbai sights into one walkable day and use the coastal road or local trains outside 9–11 AM and 6–8 PM rush windows.',
  },
  bengaluru: {
    placesToVisit: [
      'Lalbagh Botanical Garden Glass House',
      'Cubbon Park morning stroll',
      'Indiranagar & Church Street café hopping',
      'Bangalore Palace',
    ],
    localFood: [
      'Crispy Benne Masala Dosa & Filter Coffee at MTR or CTR',
      'Bisi Bele Bath & Kesari Bath',
      'Craft brews and modern South Indian plates in Indiranagar',
    ],
    travelTip:
      'Use Namma Metro Purple/Green lines to cross central Bengaluru quickly; buffer extra time for airport transfers via Outer Ring Road.',
  },
  rishikesh: {
    placesToVisit: [
      'Triveni Ghat evening Ganga Aarti',
      'Ram Jhula & Laxman Jhula riverside walk',
      'Beatles Ashram (Chaurasi Kutia)',
      'Neer Garh Waterfall hike',
    ],
    localFood: [
      'Aloo Puri & hot Jalebi near Ram Jhula',
      'Garhwali Thali with Mandua roti',
      'Riverside café smoothie bowls & masala chai in Tapovan',
    ],
    travelTip:
      'Book morning river rafting slots (9:00 AM) from Shivpuri for calmer logistics and cleaner river stretches.',
  },
  chittorgarh: {
    placesToVisit: [
      'Chittorgarh Fort (UNESCO World Heritage Site)',
      'Vijay Stambh (Tower of Victory) & Kirti Stambh',
      'Rani Padmini Palace & Gaumukh Reservoir',
      'Meera Temple inside the fort complex',
    ],
    localFood: [
      'Rajasthani Dal Baati & Gatte ki Sabzi',
      'Local Poha-Jalebi breakfast near fort gate',
      'Spiced buttermilk (Chaas) and Kachori',
    ],
    travelTip:
      'Chittorgarh Fort spans over 700 acres—keep your car or hire a local auto inside the fort so the group can cover all monuments in 3 hours.',
  },
};

const MODE_ESTIMATES: Record<TravelMode, string> = {
  car: 'Typically 2–5 hrs by road depending on highway traffic; ideal for group luggage and flexible dhaba stops.',
  bus: 'Typically 4–7 hrs between regional hubs; book AC sleeper or Volvo seats together in advance.',
  train: 'Typically 3–6 hrs on express routes; confirm PNR/coach positions so everyone boards together.',
  flight: 'Typically 1–2 hrs airborne plus 2 hrs airport buffer; coordinate shared airport cab splits.',
  bike: 'Great for scenic 20–120 km stretches; pack light daypacks and plan fuel stops every 80 km.',
  walk: 'Best for intra-city heritage loops (1–4 km); wear breathable footwear and carry water.',
};

export function getFallbackSuggestions(
  stopName: string,
  nextStopName?: string,
  travelMode?: TravelMode
): StopSuggestion {
  const normalized = stopName.trim().toLowerCase();
  const matchedKey = Object.keys(CURATED_GUIDES).find(
    (key) => normalized === key || normalized.includes(key) || key.includes(normalized)
  );

  const guide = matchedKey ? CURATED_GUIDES[matchedKey] : null;
  const legNote =
    nextStopName && travelMode
      ? `Next leg to ${nextStopName} (${travelMode}): ${MODE_ESTIMATES[travelMode]}`
      : travelMode
        ? MODE_ESTIMATES[travelMode]
        : undefined;

  if (guide) {
    return {
      placesToVisit: guide.placesToVisit,
      localFood: guide.localFood,
      travelTip: guide.travelTip,
      estimatedTravelTime: legNote,
      source: 'fallback',
    };
  }

  const cleanName = stopName.trim() || 'this stop';
  return {
    placesToVisit: [
      `${cleanName} Historic Old Town & Central Market`,
      `Main Scenic Viewpoint or Waterfront in ${cleanName}`,
      `Local Heritage Museum or Cultural Landmark`,
      `Evening promenade & neighborhood café district`,
    ],
    localFood: [
      `Regional signature thali or platter in ${cleanName}`,
      `Popular street snacks near the main bazaar`,
      `Local tea/coffee house & traditional regional dessert`,
    ],
    travelTip: `Start sightseeing in ${cleanName} early morning to beat crowds, keep small cash handy for local transport, and pin a shared meeting spot for the group.`,
    estimatedTravelTime: legNote,
    source: 'fallback',
  };
}
