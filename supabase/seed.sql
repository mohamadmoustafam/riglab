-- RigLab starting data: the 34 products, store settings, website content, categories
insert into public.products (id,k,name,spec,price,sale_price,sku,stock,featured,best_seller,new_arrival) values
('ak400','cooler','DeepCool AK400','Air · single tower · 4 heat pipes · 120 mm fan · 155 mm tall',35,0,'RL-COOLER-AK400',19,false,false,false),
('b650','board','MSI MAG B650 TOMAHAWK WIFI','AM5 · DDR5 · ATX · Wi-Fi 6E',219,0,'RL-BOARD-B650',9,false,false,false),
('b760','board','MSI PRO B760M-A DDR4','LGA1700 · DDR4 · Micro-ATX',129,0,'RL-BOARD-B760',11,false,false,false),
('c4000d','case','Corsair 4000D Airflow','Mid tower · triangular mesh front · 2 × AF120 fans · GPU up to 360 mm',104,0,'RL-CASE-C4000D',10,false,false,false),
('cx550','psu','Corsair CX550','550 W · 80 PLUS Bronze · non-modular',59,0,'RL-PSU-CX550',14,false,false,false),
('fury8','ram','Kingston FURY Beast RGB 8GB DDR5-5600','1 × 8 GB · CL40 · RGB',32,0,'RL-RAM-FURY8',22,false,false,false),
('g4060','gpu','ASUS Dual GeForce RTX 4060 OC','8 GB GDDR6 · 115 W · 227 mm · 2 fans',299,249,'RL-GPU-G4060',8,true,false,false),
('g4070s','gpu','NVIDIA GeForce RTX 4070 SUPER Founders Edition','12 GB GDDR6X · 220 W · 240 mm',599,0,'RL-GPU-G4070S',8,false,false,false),
('g4090','gpu','NVIDIA GeForce RTX 4090 Founders Edition','24 GB GDDR6X · 450 W · 304 mm · 3 slots',1799,0,'RL-GPU-G4090',1,false,false,true),
('g7800','gpu','Sapphire PULSE Radeon RX 7800 XT','16 GB GDDR6 · 266 W · 280 mm · 2 fans',499,0,'RL-GPU-G7800',5,false,false,false),
('h100i','cooler','Corsair iCUE H100i RGB ELITE','Water cooling · 240 mm AIO · 2 × AF120 RGB ELITE · RGB pump head',129,0,'RL-COOLER-H100I',8,false,false,false),
('h5','case','NZXT H5 Flow RGB (2024)','Mid tower · perforated front · 3 × F120 RGB Core front + rear fan · GPU up to 410 mm',119,0,'RL-CASE-H5',9,false,false,false),
('h9','case','NZXT H9 Flow','Dual chamber · glass front and side · 4 × F120Q fans · GPU up to 435 mm',159,0,'RL-CASE-H9',5,false,false,false),
('i5','cpu','Intel Core i5-14400F','10 cores (6P + 4E) · up to 4.7 GHz · LGA1700 · 65 W',199,0,'RL-CPU-I5',10,false,false,false),
('i7','cpu','Intel Core i7-14700K','20 cores (8P + 12E) · up to 5.6 GHz · LGA1700 · 125 W',389,0,'RL-CPU-I7',3,false,false,false),
('kraken','cooler','NZXT Kraken Elite 360 RGB','Water cooling · 360 mm AIO · 2.72" LCD pump · 3 × F120 RGB Core',299,0,'RL-COOLER-KRAKEN',4,false,false,false),
('l216','case','Lian Li Lancool 216 RGB','Mid tower · mesh front · 2 × 160 mm ARGB + 140 mm rear · GPU up to 392 mm',109,0,'RL-CASE-L216',7,false,false,false),
('lpx16','ram','Corsair Vengeance LPX 16GB DDR4-3200','2 × 8 GB · CL16 · dual channel',39,0,'RL-RAM-LPX16',24,false,false,false),
('lpx8','ram','Corsair Vengeance LPX 8GB DDR4-3200','1 × 8 GB · CL16 · 1.35 V',22,0,'RL-RAM-LPX8',30,false,false,false),
('o11','case','Lian Li O11 Dynamic EVO','Dual chamber · seamless glass corner · ARGB edge strip · fans sold separately · GPU up to 426 mm',159,0,'RL-CASE-O11',6,false,false,false),
('pa120','cooler','Thermalright Peerless Assassin 120 SE','Air · dual tower · 6 heat pipes · 2 × 120 mm fans · 155 mm tall',39,0,'RL-COOLER-PA120',7,false,false,false),
('r5','cpu','AMD Ryzen 5 7600','6 cores / 12 threads · up to 5.1 GHz · AM5 · 65 W',199,0,'RL-CPU-R5',14,false,false,false),
('r7','cpu','AMD Ryzen 7 7800X3D','8 cores / 16 threads · 96 MB L3 (3D V-Cache) · AM5 · 120 W',449,0,'RL-CPU-R7',6,false,true,false),
('rm1000x','psu','Corsair RM1000x','1000 W · 80 PLUS Gold · fully modular',179,0,'RL-PSU-RM1000X',4,false,false,false),
('rm750e','psu','Corsair RM750e','750 W · 80 PLUS Gold · fully modular · ATX 3.0',99,0,'RL-PSU-RM750E',13,false,false,false),
('s980','ssd','Samsung 980 1TB','M.2 NVMe PCIe 3.0 · up to 3,500 MB/s',69,0,'RL-SSD-S980',29,false,false,false),
('s990','ssd','Samsung 990 PRO 2TB','M.2 NVMe PCIe 4.0 · up to 7,450 MB/s',169,0,'RL-SSD-S990',18,false,false,false),
('sn850','ssd','WD_BLACK SN850X 4TB','M.2 NVMe PCIe 4.0 · up to 7,300 MB/s',279,0,'RL-SSD-SN850',2,false,false,false),
('vrgb64','ram','Corsair Vengeance RGB 64GB DDR5-6000','2 × 32 GB · CL30 · RGB',189,0,'RL-RAM-VRGB64',3,false,false,false),
('x5000','case','Corsair iCUE 5000X RGB','Mid tower · glass on 4 sides · 3 × SP120 RGB ELITE · GPU up to 420 mm',199,0,'RL-CASE-X5000',5,false,false,false),
('x670','board','ASUS ROG STRIX X670E-E GAMING WIFI','AM5 · DDR5 · ATX · PCIe 5.0 · Wi-Fi 6E',449,0,'RL-BOARD-X670',4,false,false,false),
('y60','case','HYTE Y60','Dual chamber · panoramic 3-piece glass · vertical GPU riser · 3 × 120 mm fans · GPU up to 375 mm',199,0,'RL-CASE-Y60',4,false,false,false),
('z5','ram','G.Skill Trident Z5 RGB 32GB DDR5-6000','2 × 16 GB · CL30 · RGB',115,0,'RL-RAM-Z5',16,false,false,false),
('z790','board','ASUS TUF GAMING Z790-PLUS WIFI','LGA1700 · DDR5 · ATX · Wi-Fi 6',239,0,'RL-BOARD-Z790',5,false,false,false)
on conflict (id) do nothing;
insert into public.settings (k,v) values ('store_name','"RigLab"'::jsonb) on conflict (k) do nothing;
insert into public.settings (k,v) values ('store_description','"PC parts, ready builds and a 3D builder that checks compatibility."'::jsonb) on conflict (k) do nothing;
insert into public.settings (k,v) values ('store_email','"hello@riglab.com"'::jsonb) on conflict (k) do nothing;
insert into public.settings (k,v) values ('store_phone','"+961 1 234 567"'::jsonb) on conflict (k) do nothing;
insert into public.settings (k,v) values ('store_address','"Hamra, Beirut, Lebanon"'::jsonb) on conflict (k) do nothing;
insert into public.settings (k,v) values ('store_logo','""'::jsonb) on conflict (k) do nothing;
insert into public.settings (k,v) values ('currency','"USD"'::jsonb) on conflict (k) do nothing;
insert into public.settings (k,v) values ('lbp_rate','89500'::jsonb) on conflict (k) do nothing;
insert into public.settings (k,v) values ('shipping_fee','15'::jsonb) on conflict (k) do nothing;
insert into public.settings (k,v) values ('free_shipping_over','1000'::jsonb) on conflict (k) do nothing;
insert into public.settings (k,v) values ('payment_methods','["card", "cod", "pos", "whish", "omt", "bank"]'::jsonb) on conflict (k) do nothing;
insert into public.settings (k,v) values ('content','{"announcement": {"on": true, "text": "Free delivery on orders over $1,000 \u00b7 every build checked before you pay"}, "banner": {"title": "", "subtitle": ""}, "sections": {"featured": true, "builds": true, "finder": true, "quotes": true, "why": true}, "about": "RigLab is a PC parts store with a live 3D builder that checks every build before you pay.", "social": {"instagram": "", "facebook": "", "tiktok": "", "whatsapp": ""}}'::jsonb) on conflict (k) do nothing;
insert into public.settings (k,v) values ('categories','[{"slug": "cpu", "name": "Processors", "description": "", "image": "", "active": true}, {"slug": "board", "name": "Motherboards", "description": "", "image": "", "active": true}, {"slug": "cooler", "name": "Coolers", "description": "", "image": "", "active": true}, {"slug": "ram", "name": "Memory", "description": "", "image": "", "active": true}, {"slug": "gpu", "name": "Graphics cards", "description": "", "image": "", "active": true}, {"slug": "ssd", "name": "Storage", "description": "", "image": "", "active": true}, {"slug": "psu", "name": "Power supplies", "description": "", "image": "", "active": true}, {"slug": "case", "name": "Cases", "description": "", "image": "", "active": true}, {"slug": "acc", "name": "Accessories", "description": "", "image": "", "active": true}]'::jsonb) on conflict (k) do nothing;
