-- Seed: 38 clientes Mindor
-- Gerado em: 2026-04-10

INSERT INTO clients (act_id, name, slug, status, ig_user_id)
VALUES
  ('act_2088347992012377', 'JOGADOR KIDS',     'jogador-kids',     1, '17841400454433871'),
  ('act_695542405824656',  'KJ',               'kj',               1, '17841403736843138'),
  ('act_8838032762904885', 'AF SELECT',        'af-select',        1, '17841405451266782'),
  ('act_2376190859492192', 'RV',               'rv',               1, '17841405637765137'),
  ('act_1577088256137391', 'LIMAO',            'limao',            1, '17841405866413035'),
  ('act_1566182064216361', 'MAGNATA',          'magnata',          1, '17841407290672130'),
  ('act_1676507646586812', 'BIEL DOS IPHONES', 'biel-dos-iphones', 1, '17841407609483299'),
  ('act_447570211142997',  'GRIFES STORE',     'grifes-store',     1, '17841408452055413'),
  ('act_790874785631912',  'STOP CAR',         'stop-car',         1, '17841410605560051'),
  ('act_1326775989273618', 'BL',               'bl',               1, '17841418680971515'),
  ('act_298384093291235',  'VITORIOSO 18K',    'vitorioso-18k',    1, '17841431560522179'),
  ('act_810326828260666',  'LOPES STORE',      'lopes-store',      1, '17841434787569674'),
  ('act_1258381202525562', 'BIEL DAS MARCAS',  'biel-das-marcas',  1, '17841434905733794'),
  ('act_761921246264092',  'KAMIKASE',         'kamikase',         3, '17841448290066750'),
  ('act_166578096326224',  'DEYSE IPHONES',    'deyse-iphones',    1, '17841451566647518'),
  ('act_579918184128624',  'UNI. EQUESTRE',    'uni-equestre',     1, '17841453113212935'),
  ('act_1714109155729013', 'QUEIROZ COMP.',    'queiroz-comp',     1, '17841454086214661'),
  ('act_765726572795269',  'DECK OUTLET',      'deck-outlet',      1, '17841458742516164'),
  ('act_804460994499924',  'DEYSE LUPAS',      'deyse-lupas',      1, '17841460732646892'),
  ('act_1027101715373407', 'JOGADOR CARO',     'jogador-caro',     1, '17841461900702725'),
  ('act_1092303325662191', 'DICHAVA MOTO',     'dichava-moto',     1, '17841461964183447'),
  ('act_1471423594124626', 'GROW FOR GIRL',    'grow-for-girl',    1, '17841465336124334'),
  ('act_1246653106665984', 'MUNDO PHONE',      'mundo-phone',      1, '17841467540321764'),
  ('act_1931203864163321', '2M',               '2m',               1, '17841467680585675'),
  ('act_707504992430768',  'FV',               'fv',               1, '17841472699304748'),
  ('act_837947148059144',  'GABR',             'gabr',             1, '17841473489857006'),
  ('act_1864053377713255', 'GLOW STORE',       'glow-store',       1, '17841473530803714'),
  ('act_986404862880597',  'CHEFAO',           'chefao',           1, '17841474166185512'),
  ('act_1157533568765315', 'THEO',             'theo',             1, '17841475267503173'),
  ('act_658316570400894',  'GG IMPORTS',       'gg-imports',       1, '17841480100112140'),
  ('act_1036273487642988', 'GR IMPORTS',       'gr-imports',       1, NULL),
  ('act_1189009495945841', 'GRD',              'grd',              1, NULL),
  ('act_1267396387885743', 'NEW IMPORTS',      'new-imports',      1, NULL),
  ('act_1854459591699966', 'VILA D JHONY',     'vila-d-jhony',     1, NULL),
  ('act_2003620863377609', 'JOIA RARA',        'joia-rara',        1, NULL),
  ('act_2745752065578133', 'NM',               'nm',               1, NULL),
  ('act_374382125671598',  'GRECCO',           'grecco',           1, NULL),
  ('act_500845561722749',  'STATUS',           'status',           1, NULL)
ON CONFLICT (act_id) DO UPDATE SET
  name       = EXCLUDED.name,
  slug       = EXCLUDED.slug,
  status     = EXCLUDED.status,
  ig_user_id = COALESCE(EXCLUDED.ig_user_id, clients.ig_user_id);

SELECT count(*) AS total_clients FROM clients;
