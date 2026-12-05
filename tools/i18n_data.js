/* ---------- French for the hub's own data (economic indicators and city profiles) ----------
   These datasets are built by AIA Canada from Statistics Canada and Bank of Canada figures, so their titles, series names,
   notes, sources and period labels are translated here, at the data level: charts, tables, copies and CSV files all follow.
   Report content read from a PDF is not touched (it is already in the report's own language). */
const FRD = {
  'Economy': 'Économie', 'Cities': 'Villes',
  'Gasoline and diesel sold for road vehicles, Canada': 'Essence et diesel vendus pour les véhicules routiers, Canada',
  'Gasoline sold for road vehicles, by province': 'Essence vendue pour les véhicules routiers, par province',
  'Gasoline and diesel supplied each month, Canada': 'Essence et diesel fournis chaque mois, Canada',
  'Gasoline (net sales)': 'Essence (ventes nettes)', 'Diesel (net sales)': 'Diesel (ventes nettes)', 'Motor gasoline': 'Essence à moteur',
  'Distillate fuel oil (diesel and light heating oil)': 'Mazout léger (diesel et mazout de chauffage léger)',
  'Newfoundland and Labrador': 'Terre-Neuve-et-Labrador', 'Prince Edward Island': 'Île-du-Prince-Édouard', 'Nova Scotia': 'Nouvelle-Écosse', 'New Brunswick': 'Nouveau-Brunswick',
  'Quebec': 'Québec', 'British Columbia': 'Colombie-Britannique',
  'Vehicle repair and parts prices vs. overall inflation, Canada': 'Prix des réparations et des pièces de véhicules par rapport à l’inflation générale, Canada',
  'Cost of owning a vehicle: price change by item, Canada': 'Coût de possession d’un véhicule : variation des prix par poste, Canada',
  'Electric and hybrid share of new vehicle registrations, Canada': 'Part des véhicules électriques et hybrides dans les nouvelles immatriculations, Canada',
  'New vehicle registrations per quarter, Canada': 'Nouvelles immatriculations de véhicules par trimestre, Canada',
  'Electric and hybrid light vehicles on the road, Canada': 'Véhicules légers électriques et hybrides en circulation, Canada',
  'Monthly sales at auto parts, accessories and tire retailers, Canada': 'Ventes mensuelles des détaillants de pièces, d’accessoires et de pneus d’automobiles, Canada',
  'People employed in automotive repair and maintenance, Canada': 'Personnes employées en réparation et entretien de véhicules automobiles, Canada',
  'Average weekly earnings: automotive repair vs. all industries, Canada': 'Rémunération hebdomadaire moyenne : réparation automobile et ensemble des industries, Canada',
  'Economic output of automotive repair and maintenance, Canada': 'Production économique de la réparation et de l’entretien de véhicules automobiles, Canada',
  'Unemployment rate, Canada': 'Taux de chômage, Canada',
  'Household debt service ratio, Canada': 'Ratio du service de la dette des ménages, Canada',
  'Household interest payments as a share of disposable income, Canada': 'Paiements d’intérêts des ménages en proportion du revenu disponible, Canada',
  'Household debt payments, Canada': 'Paiements sur la dette des ménages, Canada',
  'Bank of Canada policy interest rate': 'Taux directeur de la Banque du Canada',
  'Canadian dollar in US cents': 'Dollar canadien en cents américains',
  'All industries': 'Ensemble des industries', 'All items (overall inflation)': 'Ensemble des produits (inflation générale)',
  'Auto parts, accessories and tire retailers': 'Détaillants de pièces, d’accessoires et de pneus d’automobiles',
  'Automotive repair and maintenance': 'Réparation et entretien de véhicules automobiles',
  'Bank of Canada policy rate': 'Taux directeur de la Banque du Canada', 'Battery electric': 'Électrique à batterie', 'Consumer debt': 'Dette à la consommation',
  'Gasoline': 'Essence', 'Hybrid (not plug-in)': 'Hybride (non rechargeable)', 'Maintenance and repair services': 'Services d’entretien et de réparation',
  'Mortgage': 'Hypothèque', 'Mortgage debt payments': 'Paiements sur la dette hypothécaire', 'New vehicles registered': 'Véhicules neufs immatriculés',
  'Non-mortgage': 'Non hypothécaire', 'Non-mortgage debt payments': 'Paiements sur la dette non hypothécaire', 'Parts, accessories and supplies': 'Pièces, accessoires et fournitures',
  'Plug-in hybrid': 'Hybride rechargeable', 'Purchase of passenger vehicles': 'Achat de véhicules de tourisme', 'Total debt service ratio': 'Ratio total du service de la dette',
  'Total, interest only': 'Total, intérêts seulement', 'US cents per Canadian dollar': 'Cents américains par dollar canadien', 'Unemployment rate': 'Taux de chômage',
  'Vehicle insurance premiums': 'Primes d’assurance automobile', 'Vehicle parts, maintenance and repairs': 'Pièces, entretien et réparations de véhicules',
  'Median age by metro area': 'Âge médian par région métropolitaine', 'Median household income by metro area, 2020': 'Revenu médian des ménages par région métropolitaine, 2020',
  'Share of commuters who drive to work, by metro area': 'Part des navetteurs qui se rendent au travail en voiture, par région métropolitaine',
  'Share of commuters who take public transit, by metro area': 'Part des navetteurs qui utilisent le transport en commun, par région métropolitaine',
  'Average commute time by metro area': 'Durée moyenne du trajet domicile-travail par région métropolitaine',
  'Electric share of new vehicles by metro area, past four quarters': 'Part des véhicules électriques dans les véhicules neufs par région métropolitaine, quatre derniers trimestres',
  'Median age': 'Âge médian', 'Share of commuters who drive to work': 'Part des navetteurs qui se rendent au travail en voiture',
  'Share of commuters who take public transit': 'Part des navetteurs qui utilisent le transport en commun', 'Average commute time': 'Durée moyenne du trajet domicile-travail',
  'Electric share of new vehicles': 'Part des véhicules électriques dans les véhicules neufs', 'Median household income': 'Revenu médian des ménages',
  'Electric share of new vehicle registrations': 'Part des véhicules électriques dans les nouvelles immatriculations',
  'Consumer prices, change from a year earlier': 'Prix à la consommation, variation sur un an', 'Age mix of the population': 'Répartition de la population par âge',
  'Median household income, 2020': 'Revenu médian des ménages, 2020', 'How people get to work': 'Mode de transport pour se rendre au travail',
  'Under 15': 'Moins de 15 ans', '15 to 64': '15 à 64 ans', '65 and older': '65 ans et plus', 'Car, truck or van': 'Automobile, camion ou fourgonnette',
  'Public transit': 'Transport en commun', 'Walk or bike': 'Marche ou vélo', 'Other': 'Autre', 'Population': 'Population', 'Population growth': 'Croissance de la population',
};
// sentences and fragments inside notes, sources and takeaways (longest first)
const FRD_PARTS = [
  ['Litres sold in the year on which road taxes were paid. Net sales leave out fuel used off the road, such as in farming, forestry, construction and mining.', 'Litres vendus au cours de l’année sur lesquels des taxes routières ont été payées. Les ventes nettes excluent le carburant utilisé hors route, par exemple en agriculture, en foresterie, en construction et dans les mines.'],
  ['Products supplied to the Canadian market, a measure of how much fuel was used, converted from cubic metres to litres.', 'Produits fournis au marché canadien, une mesure de la quantité de carburant utilisée, convertis de mètres cubes en litres.'],
  ['Net sales of gasoline in the year, in litres. The territories are not shown.', 'Ventes nettes d’essence au cours de l’année, en litres. Les territoires ne sont pas présentés.'],
  ['Sales of fuel used for road motor vehicles, annual', 'Ventes de carburants destinés aux véhicules automobiles routiers, données annuelles'],
  ['Petroleum products by supply and disposition, monthly', 'Produits pétroliers selon l’approvisionnement et l’utilisation, données mensuelles'],
  ['Obligated payments of principal and interest as a share of household disposable income, seasonally adjusted. The more income goes to debt payments, the less is left for discretionary spending, including deferrable vehicle maintenance.', 'Paiements obligatoires de capital et d’intérêts en proportion du revenu disponible des ménages, désaisonnalisés. Plus le revenu sert à rembourser la dette, moins il en reste pour les dépenses discrétionnaires, y compris l’entretien de véhicule qui peut être reporté.'],
  ['Interest-only debt service ratios, seasonally adjusted. Consumer debt includes car loans, credit cards and lines of credit.', 'Ratios du service de la dette, intérêts seulement, désaisonnalisés. La dette à la consommation comprend les prêts automobiles, les cartes de crédit et les marges de crédit.'],
  ['Most replacement parts are priced in US dollars, so a weaker Canadian dollar tends to raise parts costs.', 'La plupart des pièces de rechange sont vendues en dollars américains; un dollar canadien plus faible tend donc à faire augmenter le coût des pièces.'],
  ['Change in population over five years. Growing areas mean more vehicles and more demand for service.', 'Variation de la population sur cinq ans. Une région en croissance signifie plus de véhicules et plus de demande de services.'],
  ['Total income of households in 2020, from the 2021 Census. 2020 incomes include pandemic benefits.', 'Revenu total des ménages en 2020, selon le Recensement de 2021. Les revenus de 2020 comprennent les prestations liées à la pandémie.'],
  ['Car, truck or van, as driver or passenger. 2021 Census, taken during the pandemic.', 'Automobile, camion ou fourgonnette, comme conducteur ou passager. Recensement de 2021, mené pendant la pandémie.'],
  ['2021 Census, taken during the pandemic, when transit use was lower than usual.', 'Recensement de 2021, mené pendant la pandémie, alors que l’utilisation du transport en commun était plus faible qu’à l’habitude.'],
  ['Battery electric and plug-in hybrid, as a share of all new vehicles registered in the quarter.', 'Véhicules électriques à batterie et hybrides rechargeables, en proportion de tous les véhicules neufs immatriculés au cours du trimestre.'],
  ['Battery electric and plug-in hybrid, as a share of all new vehicles registered', 'Véhicules électriques à batterie et hybrides rechargeables, en proportion de tous les véhicules neufs immatriculés'],
  ['Not published for some areas.', 'Non publié pour certaines régions.'],
  ['Change from the first year shown, so areas of different sizes can be compared.', 'Variation par rapport à la première année indiquée, pour comparer des régions de tailles différentes.'],
  ['All items. Statistics Canada publishes prices for a few large cities only.', 'Ensemble des produits. Statistique Canada ne publie les prix que pour quelques grandes villes.'],
  ['Main way of getting to work, 2021 Census (taken during the pandemic).', 'Principal mode de transport pour se rendre au travail, Recensement de 2021 (mené pendant la pandémie).'],
  ['Principal and interest paid on household debt, seasonally adjusted at annual rates.', 'Capital et intérêts payés sur la dette des ménages, désaisonnalisés au taux annuel.'],
  ['Unadjusted for seasonality: compare the same month across years.', 'Données non désaisonnalisées : comparez le même mois d’une année à l’autre.'],
  ['Vehicles weighing 4,536 kg or less registered in the year.', 'Véhicules de 4 536 kg ou moins immatriculés au cours de l’année.'],
  ['Share of all new vehicles registered in the quarter.', 'Part de tous les véhicules neufs immatriculés au cours du trimestre.'],
  ['Three-month moving average, seasonally adjusted.', 'Moyenne mobile de trois mois, désaisonnalisée.'],
  ['Census metropolitan areas, 2021 boundaries.', 'Régions métropolitaines de recensement, limites de 2021.'],
  ['Total income of households, 2021 Census.', 'Revenu total des ménages, Recensement de 2021.'],
  ['Change from the same month a year earlier.', 'Variation par rapport au même mois de l’année précédente.'],
  ['Seasonally adjusted at annual rates.', 'Désaisonnalisé au taux annuel.'],
  ['One way, in minutes. 2021 Census.', 'Aller simple, en minutes. Recensement de 2021.'],
  ['Rate at the end of each month.', 'Taux à la fin de chaque mois.'],
  ['Debt service indicators of households, national balance sheet accounts', 'Indicateurs du service de la dette des ménages, comptes du bilan national'],
  ['Employment by industry, monthly, unadjusted, NAICS 8111', 'Emploi selon l’industrie, données mensuelles non désaisonnalisées, SCIAN 8111'],
  ['Average weekly earnings by industry, monthly, including overtime', 'Rémunération hebdomadaire moyenne selon l’industrie, données mensuelles, y compris les heures supplémentaires'],
  ['Labour Force Survey, seasonally adjusted', 'Enquête sur la population active, données désaisonnalisées'],
  ['Consumer Price Index, monthly, not seasonally adjusted', 'Indice des prix à la consommation, mensuel, non désaisonnalisé'],
  ['New motor vehicle registrations, quarterly', 'Immatriculations de véhicules automobiles neufs, données trimestrielles'],
  ['Monthly retail trade sales, seasonally adjusted', 'Ventes mensuelles du commerce de détail, désaisonnalisées'],
  ['Vehicle registrations, by type of vehicle and fuel type', 'Immatriculations de véhicules, selon le type de véhicule et le type de carburant'],
  ['GDP at basic prices by industry, chained 2017 dollars', 'PIB aux prix de base par industrie, dollars enchaînés de 2017'],
  ['three-month moving average, seasonally adjusted', 'moyenne mobile de trois mois, désaisonnalisée'],
  ['series FXUSDCAD, monthly average', 'série FXUSDCAD, moyenne mensuelle'], ['target for the overnight rate', 'cible du taux du financement à un jour'], ['Valet API (series', 'API Valet (série'],
  ['Statistics Canada, 2021 Census, Table', 'Statistique Canada, Recensement de 2021, tableau'], ['Statistics Canada, Table', 'Statistique Canada, tableau'],
  ['Statistics Canada', 'Statistique Canada'], ['Bank of Canada', 'Banque du Canada'],
  ['Aged 65 and older:', '65 ans et plus :'], ['Drive to work:', 'Se rendent au travail en voiture :'], ['· transit:', '· transport en commun :'], ['Canada: ', 'Canada : '],
];
const FRD_RX = [
  [/^Population by metro area, July 1, (\d{4})$/, m => `Population par région métropolitaine, 1er juillet ${m[1]}`],
  [/^Population by metro area$/, () => 'Population par région métropolitaine'],
  [/^Population growth by metro area, (\d{4}) to (\d{4})$/, m => `Croissance de la population par région métropolitaine, de ${m[1]} à ${m[2]}`],
  [/^Population growth by metro area$/, () => 'Croissance de la population par région métropolitaine'],
  [/^Unemployment rate by metro area, (.*)$/, m => `Taux de chômage par région métropolitaine, ${frPeriod(m[1])}`],
  [/^Unemployment rate by metro area$/, () => 'Taux de chômage par région métropolitaine'],
  [/^Population change since (\d{4})$/, m => `Variation de la population depuis ${m[1]}`],
];
const FR_MON = { Jan: 'janv.', Feb: 'févr.', Mar: 'mars', Apr: 'avr.', May: 'mai', Jun: 'juin', Jul: 'juill.', Aug: 'août', Sep: 'sept.', Oct: 'oct.', Nov: 'nov.', Dec: 'déc.' };
// "Oct 2026" -> "oct. 2026", "Q2 2026" -> "T2 2026"
function frPeriod(s) {
  let m = /^([A-Z][a-z]{2}) (\d{4})$/.exec(s); if (m && FR_MON[m[1]]) return `${FR_MON[m[1]]} ${m[2]}`;
  m = /^Q([1-4]) (\d{4})$/.exec(s); if (m) return `T${m[1]} ${m[2]}`;
  return s;
}
function frStr(s) {
  if (typeof s !== 'string' || !s) return s;
  if (FRD[s]) return FRD[s];
  for (const [rx, fn] of FRD_RX) { const m = rx.exec(s); if (m) return fn(m); }
  return frPeriod(s);
}
function frText(s) {
  if (typeof s !== 'string' || !s) return s;
  let o = s;
  for (const [a, b] of FRD_PARTS) if (o.includes(a)) o = o.split(a).join(b);
  return o.replace(/July 1, (\d{4})/g, '1er juillet $1').replace(/\bQ([1-4]) (\d{4}) to Q([1-4]) (\d{4})/g, 'T$1 $2 à T$3 $4');
}
// One of the hub's own datasets, in the viewer's language
function frData(ds) {
  if (LANG !== 'fr' || !ds) return ds;
  const o = { ...ds, title: frStr(ds.title), ref: frStr(ds.ref), note: frText(ds.note), source: frText(ds.source) };
  if (Array.isArray(ds.cats)) o.cats = ds.cats.map(frStr);
  if (Array.isArray(ds.series)) o.series = ds.series.map(s => ({ ...s, name: frStr(s.name) }));
  if (typeof ds.insight === 'string') o.insight = frText(ds.insight);
  if (typeof ds.highlight === 'string') o.highlight = frStr(ds.highlight);
  return o;
}
