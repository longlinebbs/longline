// Geography that keeps still. Capitals by part of the world, so that the wrong answers are likely ones, and other questions with their own.
const C = {
  Europe: 'France:Paris Germany:Berlin Italy:Rome Spain:Madrid Portugal:Lisbon Ireland:Dublin Norway:Oslo Sweden:Stockholm Finland:Helsinki Denmark:Copenhagen Iceland:Reykjavik Poland:Warsaw Austria:Vienna Hungary:Budapest Greece:Athens Romania:Bucharest Bulgaria:Sofia Belgium:Brussels Switzerland:Bern Croatia:Zagreb Slovenia:Ljubljana Slovakia:Bratislava Estonia:Tallinn Latvia:Riga Lithuania:Vilnius Albania:Tirana Malta:Valletta',
  Asia: 'Japan:Tokyo China:Beijing Thailand:Bangkok Vietnam:Hanoi Philippines:Manila Mongolia:Ulaanbaatar Nepal:Kathmandu Bhutan:Thimphu Bangladesh:Dhaka Pakistan:Islamabad Laos:Vientiane Cambodia:Phnom_Penh South_Korea:Seoul Malaysia:Kuala_Lumpur Uzbekistan:Tashkent Oman:Muscat Jordan:Amman Turkey:Ankara',
  Africa: 'Egypt:Cairo Kenya:Nairobi Ethiopia:Addis_Ababa Ghana:Accra Nigeria:Abuja Senegal:Dakar Morocco:Rabat Tunisia:Tunis Algeria:Algiers Uganda:Kampala Rwanda:Kigali Zambia:Lusaka Zimbabwe:Harare Botswana:Gaborone Namibia:Windhoek Mozambique:Maputo Madagascar:Antananarivo Mali:Bamako',
  Americas: 'Canada:Ottawa Mexico:Mexico_City Cuba:Havana Jamaica:Kingston Panama:Panama_City Costa_Rica:San_José Guatemala:Guatemala_City Honduras:Tegucigalpa Nicaragua:Managua Colombia:Bogotá Ecuador:Quito Peru:Lima Chile:Santiago Argentina:Buenos_Aires Uruguay:Montevideo Paraguay:Asunción Brazil:Brasília Venezuela:Caracas',
  'the Pacific': 'Australia:Canberra New_Zealand:Wellington Fiji:Suva Samoa:Apia Tonga:Nukuʻalofa Vanuatu:Port_Vila',
  'the United States': 'Texas:Austin Maine:Augusta Ohio:Columbus Vermont:Montpelier Oregon:Salem Nevada:Carson_City Kansas:Topeka Alaska:Juneau Hawaii:Honolulu Montana:Helena Idaho:Boise Utah:Salt_Lake_City Arizona:Phoenix Colorado:Denver Iowa:Des_Moines Missouri:Jefferson_City Kentucky:Frankfort Tennessee:Nashville Georgia:Atlanta Florida:Tallahassee Virginia:Richmond Delaware:Dover Michigan:Lansing Illinois:Springfield Wisconsin:Madison Minnesota:Saint_Paul Louisiana:Baton_Rouge Alabama:Montgomery Mississippi:Jackson California:Sacramento Washington:Olympia Wyoming:Cheyenne Nebraska:Lincoln',
};
const plain = s => s.replaceAll('_', ' ').replace('Nukuʻalofa', 'Nukualofa'), dash = s => s.split(' ').map(x => x.split(':').map(plain));
export const CAPITALS = Object.entries(C).map(([where, s]) => ({ where, list: dash(s) }));
// question | right | wrong | wrong | wrong
export const FACTS = `
Which is the largest ocean?|Pacific|Atlantic|Indian|Arctic
Which continent has the most countries?|Africa|Asia|Europe|South America
Which desert covers much of northern Africa?|Sahara|Gobi|Kalahari|Atacama
Which river runs through the Grand Canyon?|Colorado|Missouri|Snake|Rio Grande
Which river runs through London?|Thames|Severn|Seine|Mersey
Which river runs through Paris?|Seine|Loire|Rhône|Rhine
Which river runs through Cairo?|Nile|Niger|Congo|Zambezi
Which river runs through Baghdad?|Tigris|Jordan|Indus|Nile
Which mountains separate France and Spain?|Pyrenees|Alps|Apennines|Carpathians
Which mountains run down the west side of South America?|Andes|Rockies|Atlas|Urals
Mount Kilimanjaro is in which country?|Tanzania|Kenya|Uganda|Ethiopia
Mount Fuji is in which country?|Japan|South Korea|China|Vietnam
Machu Picchu is in which country?|Peru|Bolivia|Chile|Mexico
Which is the smallest continent?|Australia|Europe|Antarctica|South America
Which is the smallest country in the world by area?|Vatican City|Monaco|San Marino|Malta
Which country has the largest area?|Russia|Canada|China|United States
Which is the largest of the Great Lakes?|Superior|Michigan|Huron|Erie
Which Great Lake is entirely inside the United States?|Michigan|Ontario|Superior|Erie
Which U.S. state is the largest by area?|Alaska|Texas|California|Montana
Which U.S. state is the smallest by area?|Rhode Island|Delaware|Connecticut|New Jersey
Which U.S. state touches only one other state?|Maine|Florida|Washington|Rhode Island
Which country is shaped like a boot?|Italy|Greece|Portugal|Croatia
Which strait lies between Alaska and Russia?|Bering|Gibraltar|Magellan|Cook
Which canal joins the Mediterranean and the Red Sea?|Suez|Panama|Kiel|Corinth
Which canal joins the Atlantic and the Pacific?|Panama|Suez|Erie|Kiel
Which country has the city of Marrakesh?|Morocco|Tunisia|Egypt|Algeria
Which country has the city of Mumbai?|India|Pakistan|Bangladesh|Sri Lanka
Which country has the city of Kyoto?|Japan|China|Thailand|Vietnam
Which country has the city of Krakow?|Poland|Hungary|Slovakia|Austria
Which country has the city of Rotterdam?|Netherlands|Belgium|Germany|Denmark
Which country has the city of Gothenburg?|Sweden|Norway|Denmark|Finland
Which country has the city of Porto?|Portugal|Spain|Brazil|Italy
Which country has the city of Medellín?|Colombia|Venezuela|Peru|Ecuador
Which country has the city of Casablanca?|Morocco|Spain|Egypt|Lebanon
Angel Falls, the highest waterfall, is in which country?|Venezuela|Brazil|Canada|Zambia
Victoria Falls lies between Zimbabwe and which country?|Zambia|Botswana|Kenya|Malawi
Niagara Falls lies between the United States and which country?|Canada|Mexico|Iceland|Cuba
The Great Barrier Reef is off the coast of which country?|Australia|Indonesia|Fiji|Philippines
The Galápagos Islands belong to which country?|Ecuador|Chile|Peru|Colombia
Easter Island belongs to which country?|Chile|Peru|France|New Zealand
Greenland is part of the kingdom of which country?|Denmark|Norway|Iceland|Canada
Which ocean is at the North Pole?|Arctic|Atlantic|Pacific|Southern
Which is the longest river in South America?|Amazon|Orinoco|Paraná|Magdalena
Which is the longest river in Europe?|Volga|Danube|Rhine|Dnieper
Which is the deepest lake in the world?|Baikal|Tanganyika|Superior|Victoria
Stonehenge is in which country?|England|Ireland|France|Denmark
Angkor Wat is in which country?|Cambodia|Thailand|Myanmar|Laos
Petra, the city cut into rock, is in which country?|Jordan|Egypt|Turkey|Oman
The Atacama Desert is mostly in which country?|Chile|Mexico|Namibia|Australia
The Gobi Desert lies in China and which country?|Mongolia|Nepal|Kazakhstan|India
Which sea lies between Italy and Croatia?|Adriatic|Aegean|Baltic|Black
Which sea is north of Turkey?|Black|Red|Caspian|Aegean
Which country lies directly south of the United States?|Mexico|Guatemala|Cuba|Belize
Which country is completely surrounded by South Africa?|Lesotho|Eswatini|Botswana|Namibia
Which line runs around the middle of the Earth?|Equator|Prime Meridian|Tropic of Cancer|Date Line
Yellowstone is mostly in which state?|Wyoming|Montana|Idaho|Colorado
Mount Rushmore is in which state?|South Dakota|North Dakota|Wyoming|Nebraska
The Everglades are in which state?|Florida|Louisiana|Georgia|Texas
`.trim().split('\n').map(x => x.split('|'));
