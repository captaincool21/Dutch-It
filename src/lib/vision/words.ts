// Words that turn up on restaurant bills. Used to settle letters that look
// alike in print (O/0, I/l/1, rn/m), never to invent text that isn't there.
const TEXT = `
total subtotal sub grand amount amt net payable round off rounding rounded service charge charges tax taxes cgst sgst igst gst
vat cess discount disc offer coupon less tip packing packaging delivery bill invoice inv no number table date time qty quantity
rate price item items particulars description cashier captain steward server waiter order ord by token covers pax guest guests
name phone mob mobile tel gstin fssai lic kot thank you visit again please come welcome cash card upi paid change due tender
restaurant cafe bar kitchen hotel dhaba lounge bistro grill house food foods hospitality private limited pvt ltd llp road floor
ground first second street nagar bangalore bengaluru mumbai delhi pune chennai hyderabad kolkata karnataka maharashtra india
liquor alcohol beverage on of and with the in to for dine takeaway parcel
paneer tikka butter chicken mutton fish prawn egg eggs veg non masala dal daal makhani makhni tadka fry fried rice jeera naan
roti tandoori garlic kulcha paratha lachha stuffed plain missi rumali aloo gobi matar mushroom palak kadai kadhai handi korma
kofta malai shahi chilli chili manchurian noodles hakka schezwan szechuan spring roll rolls soup hot sour sweet corn manchow
tomato tamatar shorba salad green onion raita boondi papad peanut amritsari chole bhature chana rajma pav bhaji vada
idli dosa uttapam sambar rasam upma poha pongal medu mysore rava ghee podi biryani biriyani hyderabadi dum pulao kebab kabab seekh
shami galouti reshmi hariyali afghani angara lollipop wings kadhi bhuna rogan josh nihari keema kheema lamb pork bacon sausage
burger pizza pasta sandwich fries cheese cheesy margherita pepperoni farmhouse grilled toast wrap taco nachos momos momo
steamed bread garlic white red sauce alfredo arrabiata penne spaghetti lasagne risotto steak platter combo thali meal meals mini
special regular large small medium half full plate portion extra single double jumbo
gulab jamun rasmalai rasgulla kulfi ice cream brownie cake chocolate vanilla strawberry mango pista falooda halwa gajar jalebi
kheer phirni sundae waffle pancake pastry cheesecake dessert tiramisu
tea chai coffee filter cappuccino latte espresso americano mocha cold iced lemon lemonade ginger mint green black milk badam
juice fresh lime soda orange watermelon pineapple apple shake milkshake smoothie lassi buttermilk chaas jaljeera water mineral
bottle can coke cola diet pepsi sprite fanta limca thums thumbs up maaza redbull tonic mojito virgin mocktail blue lagoon
beer draught pint pitcher mug kingfisher premium ultra strong lager budweiser heineken corona carlsberg tuborg bira hoegaarden
simba whisky whiskey vodka rum gin wine tequila brandy scotch bourbon peg shot old monk smirnoff absolut bacardi jameson johnnie
walker label blenders pride royal stag signature glenfiddich chivas regal antiquity sula cabernet shiraz sauvignon breezer
cocktail margarita martini sangria long island bloody mary cosmopolitan daiquiri screwdriver
samosa kachori pakora pakoda bhajiya cutlet tikki chaat bhel puri pani sev dahi golgappa dabeli misal vadapav frankie kathi
crispy crunchy spicy roasted smoked peri tandoor lasooni amul baby fingers finger babycorn broccoli
hara bhara dahi ke kebab da ka ki murgh murg makhanwala lababdar pasanda patiala punjabi kashmiri kolhapuri chettinad andhra
malabar goan bengali gujarati rajasthani tawa curry gravy dry boneless surmai pomfret crab squid basa
`;

export const WORDS: readonly string[] = Array.from(new Set(TEXT.split(/\s+/).filter((w) => w.length > 1)));

const byLength = new Map<number, string[]>();
for (const w of WORDS) byLength.set(w.length, [...(byLength.get(w.length) ?? []), w]);

export const wordsOfLength = (n: number): readonly string[] => byLength.get(n) ?? [];
export const isKnownWord = (w: string) => wordsOfLength(w.length).includes(w.toLowerCase());
