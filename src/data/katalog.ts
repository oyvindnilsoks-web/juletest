// Katalog over julebrus og juleøl i norske butikker (MENY, desember 2026), til «Velg fra lista».
// bilde = id hos bilder.ngdata.no. Bildet hentes via /logo/<id> (Netlify-proxy, se netlify.toml),
// så nettleseren kan gjøre det om til en data-URL som lagres hemmelig sammen med testen.
// Ny sort: legg til en linje. Verten kan alltid skrive inn sine egne i tillegg.

export interface Katalogvare {
  navn: string
  bilde?: string
}

export const KATALOG: Record<string, Katalogvare[]> = {
  brus: [
    { navn: 'Hamar Julebrus', bilde: '7044610871646' },
    { navn: 'Hamar Julebrus Lett', bilde: '7044610875934' },
    { navn: 'Rudolf & Nissens Julebrus', bilde: '7033850007656' },
    { navn: 'Rudolf & Nissens Julebrus Lett', bilde: '7033850007625' },
    { navn: 'Rudolf & Nissens Julebrus uten sukker', bilde: '7033850009162' },
    { navn: 'Rudolf & Nissemors Julebrus', bilde: '7033850012872' },
    { navn: 'Trio Julebrus', bilde: '7037120025692' },
    { navn: 'Trio Julebrus Lett', bilde: '7037120025777' },
    { navn: 'Ringnes Julebrus', bilde: '7044610871653' },
    { navn: 'Mack Julebrus', bilde: '7037120002068' },
    { navn: 'Mack Julebrus Lett', bilde: '7037120029331' },
    { navn: 'Solo Super Julebrus', bilde: '7044610878256' },
    { navn: 'Aass Julebrus', bilde: '7033050830627' },
    { navn: 'Dahls Julebrus', bilde: '7044610873428' },
    { navn: 'Hansa Julebrus', bilde: '7030019527512' },
    { navn: 'CB Julebrus', bilde: '7030019524498' },
    { navn: 'Fanta Rød Julebrus Zero Sugar', bilde: '5000112697353' },
    { navn: 'Arendals Julebrus', bilde: '7072217000985' },
    { navn: 'Biznissen Julebrus (Wettre Bryggeri)', bilde: '7090038930403' },
    { navn: 'Frukthagen Hardanger Julebrus', bilde: '7034280111319' },
    { navn: 'Nøisom Julebrus Flåklypa uten sukker', bilde: '7090034396982' },
    { navn: 'Nøisom Gamlebyens Julebrus', bilde: '7090034394797' },
    { navn: 'Oral Bee Julebrus Cherry', bilde: '7090059090766' },
    { navn: 'Oral Bee Julebrus Kanel & vanilje', bilde: '7090059090490' },
    { navn: 'Skviz Julebrus', bilde: '7090044042060' },
    { navn: 'Askim Julebrus med bringebær', bilde: '7025441022513' },
    { navn: 'Lykki Økologisk Julebrus', bilde: '7090056760167' },
    { navn: 'Kinn Julebrus', bilde: '7073569000111' },
    { navn: 'Sagene Julebrus', bilde: '7090036242485' },
    { navn: 'Oppegård Brus Julebrus', bilde: '7090061430031' },
    { navn: 'Færder Julebrus', bilde: '7090036471779' },
  ],
  ol: [
    { navn: 'Ringnes Juleøl', bilde: '7044610047973' },
    { navn: 'Tuborg Juleøl', bilde: '7044610720951' },
    { navn: 'Aass Juleøl', bilde: '7033050828549' },
    { navn: 'Aass Bryggerimesterens Juleøl', bilde: '7033050815600' },
    { navn: 'Mack Juleøl', bilde: '7037120115409' },
    { navn: 'Mack Juleøl Vellagret', bilde: '7037120021991' },
    { navn: 'Mack God Jul Lite', bilde: '7037120025890' },
    { navn: 'Dahls Juleøl', bilde: '7044610872438' },
    { navn: 'Dahls Julebrygg', bilde: '7044610047911' },
    { navn: 'Hansa Juleøl', bilde: '7030019502328' },
    { navn: 'Hansa Julebrygg Ekstra vellagret', bilde: '7030019518145' },
    { navn: 'Schous Juleøl', bilde: '7044610878072' },
    { navn: 'Frydenlund Juleøl', bilde: '7044610875965' },
    { navn: 'Sagene Rød Jul', bilde: '7090036241082' },
    { navn: 'Kinn Advent Mørk Lager', bilde: '7073569000203' },
    { navn: 'Kinn Julefred', bilde: '7090027910157' },
    { navn: 'Kinn Solsnu', bilde: '7090027916036' },
    { navn: '7 Fjell Julekos', bilde: '7072206002525' },
    { navn: '7 Fjell Julestjerne', bilde: '7072206002549' },
    { navn: 'Arendals 1839 Juleøl', bilde: '7072217000893' },
    { navn: 'AB Juleøl', bilde: '7072217007144' },
    { navn: 'Tuftkall Juleøl (Bryggeriet Frøya)', bilde: '7090041260054' },
    { navn: 'Misteltein Juleøl (Ekeby Gårdsbryggeri)', bilde: '7090057290014' },
    { navn: 'Munkholm Juleøl (alkoholfri)', bilde: '7044611876497' },
  ],
}

export const katalogFor = (type: string): Katalogvare[] => KATALOG[type] ?? []
export const logoUrl = (id: string) => `/logo/${id}`
