/**
 * Canonical breed table for src/lib/classify.ts (pure data, no I/O).
 *
 * Each entry: canonical name, breed group, extra aliases. The canonical name itself is always an alias.
 * Aliases are written in NORMALISED form (lowercase, letters and digits and single spaces only, the words
 * mix/mixed/cross removed): see `normalizeBreedText` in classify.ts. The inverted shelter style
 * "Noun, Modifier" is handled by the classifier ("Retriever, Labrador" is tried as "labrador retriever"),
 * so only irregular forms need an alias here.
 *
 * Group sources (where each assignment came from):
 *  - AKC  = American Kennel Club breed groups, https://www.akc.org/akc-breeds-by-group/ (standard
 *           Sporting / Hound / Working / Terrier / Toy / Non-Sporting / Herding). Assignments marked AKC come
 *           from the AKC list; those I know from it but did not re-fetch during this work are still AKC.
 *  - UKC  = United Kennel Club group (https://ukcdogs.com/breed-groups) for breeds the AKC does not recognise,
 *           used only where UKC's group maps cleanly onto the AKC-style value set.
 *  - NONE = no AKC/UKC group that maps cleanly (AKC Foundation Stock only, a landrace or a "type"). The breed
 *           is recognised (one canonical name) but the group stays 'unknown': never guess.
 *  - Verified by web search this session: Catahoula Leopard Dog and Working Kelpie are AKC Herding; Dogo
 *    Argentino is AKC Working (2020); Xoloitzcuintli is AKC Non-Sporting; American Bulldog is AKC Foundation
 *    Stock only (no group); Black Mouth Cur is a UKC Scenthound; Olde English Bulldogge is a UKC Guardian dog
 *    (no matching value). Presa Canario is a mastiff-type guardian, listed Working (AKC Working Group; not
 *    re-verified by search).
 *
 * Decisions on names that shelters spell many ways:
 *  - Pit bull type -> "American Pit Bull Terrier". It is the most specific name that three of the four shelter
 *    spellings already use ("Terrier, American Pit Bull", "American Pit Bull Terrier"), and the one UKC and
 *    Petango use. Pit Bull, Pit Bull Terrier, "Terrier, Pit Bull" all collapse into it. The AKC does not
 *    recognise it; its group is Terrier by UKC (and its AKC cousins are Terriers).
 *  - American Staffordshire Terrier and Staffordshire Bull Terrier stay SEPARATE: they are two distinct AKC
 *    breeds (both Terrier group). Shelters conflate them, but we never merge what the source distinguished.
 *  - Husky and Siberian Husky -> "Siberian Husky". Bare "Husky" is the generic shelter label and almost always
 *    the Siberian type; lossy but deliberate. "Alaskan Husky" stays its own name (a sled-dog landrace, no group).
 *  - Colour-named Labradors (Black/Yellow/Chocolate) -> "Labrador Retriever" (colour lives in dogs.color).
 *  - "Cattle Dog" and "Blue/Red Heeler" -> "Australian Cattle Dog" (the one AKC cattle-dog breed).
 *  - "Black Mouth Cur" is its own breed (UKC Scenthound -> hound).
 *  - Bare group words are group-level names, never a guessed breed: "Terrier (unspecified)" etc.
 */
export const BREED_GROUPS = ['terrier', 'herding', 'hound', 'working', 'sporting', 'toy', 'non-sporting', 'mixed', 'unknown'] as const
export type BreedGroup = (typeof BREED_GROUPS)[number]

export type BreedEntry = { name: string; group: BreedGroup; aliases: string[] }

const E = (name: string, group: BreedGroup, ...aliases: string[]): BreedEntry => ({ name, group, aliases })

export const MIXED_BREED_NAME = 'Mixed breed'
export const UNKNOWN_BREED_NAME = 'Unknown'

export const BREEDS: BreedEntry[] = [
  // ---- Terrier ----
  E('American Pit Bull Terrier', 'terrier', 'pit bull', 'pitbull', 'pit bull terrier', 'american pit bull', 'terrier pit bull', 'pit bull type'), // UKC
  E('American Staffordshire Terrier', 'terrier', 'american staffordshire', 'amstaff', 'am staff'), // AKC
  E('Staffordshire Bull Terrier', 'terrier', 'staffordshire bull', 'staffy'), // AKC
  E('Bull Terrier', 'terrier'), // AKC
  E('Jack Russell Terrier', 'terrier', 'jack russell', 'parson russell terrier', 'parson russell', 'russell terrier'), // AKC (Parson Russell / Russell Terrier)
  E('Border Terrier', 'terrier'), // AKC
  E('Cairn Terrier', 'terrier'), // AKC
  E('Rat Terrier', 'terrier'), // AKC
  E('Airedale Terrier', 'terrier'), // AKC
  E('Australian Terrier', 'terrier'), // AKC
  E('Manchester Terrier', 'terrier'), // AKC
  E('Miniature Bull Terrier', 'terrier'), // AKC
  E('Miniature Schnauzer', 'terrier'), // AKC
  E('Norfolk Terrier', 'terrier'), // AKC
  E('Scottish Terrier', 'terrier', 'scottie'), // AKC
  E('Soft Coated Wheaten Terrier', 'terrier', 'wheaten terrier'), // AKC
  E('Welsh Terrier', 'terrier'), // AKC
  E('West Highland White Terrier', 'terrier', 'westie'), // AKC
  E('Terrier (unspecified)', 'terrier', 'terrier'), // group word only; group follows the word

  // ---- Herding ----
  E('German Shepherd', 'herding', 'german shepherd dog', 'gsd'), // AKC (German Shepherd Dog)
  E('Australian Shepherd', 'herding', 'aussie'), // AKC
  E('Australian Cattle Dog', 'herding', 'cattle dog', 'blue heeler', 'red heeler', 'american blue heeler', 'heeler', 'queensland heeler'), // AKC
  E('Belgian Malinois', 'herding', 'malinois', 'belgian malinois shepherd'), // AKC
  E('Belgian Sheepdog', 'herding', 'belgian shepherd'), // AKC
  E('Belgian Tervuren', 'herding'), // AKC
  E('Dutch Shepherd', 'herding'), // AKC (Herding since 2016)
  E('Border Collie', 'herding'), // AKC
  E('Collie', 'herding', 'rough collie'), // AKC
  E('Smooth Collie', 'herding'), // AKC
  E('Shetland Sheepdog', 'herding', 'sheltie'), // AKC
  E('Old English Sheepdog', 'herding'), // AKC
  E('Pembroke Welsh Corgi', 'herding', 'corgi', 'welsh corgi'), // AKC
  E('Cardigan Welsh Corgi', 'herding'), // AKC
  E('Miniature American Shepherd', 'herding'), // AKC
  E('Bouvier des Flandres', 'herding'), // AKC
  E('Briard', 'herding'), // AKC
  E('Catahoula Leopard Dog', 'herding', 'catahoula', 'catahoula leopard'), // AKC Herding (verified by search, secondary source)
  E('Australian Kelpie', 'herding', 'kelpie', 'working kelpie'), // AKC lists Working Kelpie in Herding (verified by search, secondary source)
  E('Shepherd (unspecified)', 'herding', 'shepherd', 'shepherd dog'), // group word only; shepherd types are mostly Herding

  // ---- Hound ----
  E('Beagle', 'hound'), // AKC
  E('Bloodhound', 'hound'), // AKC
  E('Basset Hound', 'hound'), // AKC
  E('Dachshund', 'hound', 'dachshund standard smooth haired', 'dachshund miniature', 'doxie'), // AKC
  E('Greyhound', 'hound'), // AKC
  E('Whippet', 'hound'), // AKC
  E('Plott Hound', 'hound', 'plott'), // AKC
  E('Rhodesian Ridgeback', 'hound'), // AKC
  E('Irish Wolfhound', 'hound', 'irish wolfhound hound'), // AKC
  E('American Foxhound', 'hound', 'foxhound'), // AKC
  E('Coonhound', 'hound', 'coon hound'), // AKC (several coonhound breeds, all Hound; the shelter text does not say which)
  E('Black Mouth Cur', 'hound'), // UKC Scenthound (verified by search)
  E('Afghan Hound', 'hound'), // AKC
  E('Borzoi', 'hound'), // AKC
  E('Saluki', 'hound'), // AKC
  E('Hound (unspecified)', 'hound', 'hound'), // group word only

  // ---- Working ----
  E('Boxer', 'working'), // AKC
  E('Rottweiler', 'working', 'rottie'), // AKC
  E('Mastiff', 'working', 'english mastiff'), // AKC
  E('Cane Corso', 'working', 'cane corso mastiff'), // AKC
  E('Presa Canario', 'working', 'perro de presa canario'), // AKC Working (not re-verified), UKC Guardian
  E('Dogue de Bordeaux', 'working', 'french mastiff'), // AKC
  E('Dogo Argentino', 'working'), // AKC Working since 2020 (verified by search)
  E('Boerboel', 'working'), // AKC
  E('Akita', 'working'), // AKC
  E('Saint Bernard', 'working', 'st bernard'), // AKC
  E('Great Pyrenees', 'working'), // AKC
  E('Doberman Pinscher', 'working', 'doberman'), // AKC
  E('Siberian Husky', 'working', 'husky', 'siberian'), // AKC
  E('Alaskan Malamute', 'working', 'malamute'), // AKC
  E('Anatolian Shepherd Dog', 'working', 'anatolian shepherd'), // AKC
  E('Standard Schnauzer', 'working'), // AKC
  E('Giant Schnauzer', 'working'), // AKC
  E('Great Dane', 'working'), // AKC
  E('Bullmastiff', 'working'), // AKC
  E('Bernese Mountain Dog', 'working'), // AKC
  E('Newfoundland', 'working'), // AKC
  E('Samoyed', 'working'), // AKC
  E('Portuguese Water Dog', 'working'), // AKC
  E('Leonberger', 'working'), // AKC

  // ---- Sporting ----
  E('Labrador Retriever', 'sporting', 'labrador', 'lab', 'black labrador retriever', 'yellow labrador retriever', 'chocolate labrador retriever', 'black lab', 'yellow lab', 'chocolate lab'), // AKC
  E('Golden Retriever', 'sporting', 'golden'), // AKC
  E('German Shorthaired Pointer', 'sporting', 'gsp'), // AKC
  E('German Wirehaired Pointer', 'sporting'), // AKC
  E('Pointer', 'sporting', 'english pointer'), // AKC
  E('Vizsla', 'sporting'), // AKC
  E('Weimaraner', 'sporting'), // AKC
  E('American Cocker Spaniel', 'sporting', 'cocker spaniel'), // AKC
  E('English Springer Spaniel', 'sporting', 'springer spaniel'), // AKC
  E('Brittany', 'sporting', 'brittany spaniel'), // AKC
  E('English Setter', 'sporting'), // AKC
  E('Irish Setter', 'sporting'), // AKC
  E('Retriever (unspecified)', 'sporting', 'retriever'), // group word only
  E('Spaniel (unspecified)', 'sporting', 'spaniel'), // group word only

  // ---- Toy ----
  E('Chihuahua', 'toy', 'chihuahua smooth coated', 'chihuahua short coat', 'chihuahua long coat', 'chihuahua long haired', 'chihuahua smooth haired', 'chihuahua short haired'), // AKC
  E('Pomeranian', 'toy'), // AKC
  E('Pug', 'toy'), // AKC
  E('Shih Tzu', 'toy', 'shih tzu'), // AKC
  E('Maltese', 'toy'), // AKC
  E('Havanese', 'toy'), // AKC
  E('Yorkshire Terrier', 'toy', 'yorkie', 'terrier yorkshire yorkie', 'yorkshire terrier yorkie'), // AKC (Toy, despite the name)
  E('Miniature Pinscher', 'toy', 'min pin'), // AKC
  E('Toy Poodle', 'toy', 'poodle toy'), // AKC
  E('Italian Greyhound', 'toy'), // AKC
  E('Papillon', 'toy'), // AKC
  E('Pekingese', 'toy'), // AKC
  E('Cavalier King Charles Spaniel', 'toy', 'cavalier'), // AKC
  E('Chinese Crested', 'toy'), // AKC
  E('Brussels Griffon', 'toy'), // AKC
  E('Toy Fox Terrier', 'toy'), // AKC

  // ---- Non-Sporting ----
  E('Bulldog', 'non-sporting', 'english bulldog'), // AKC
  E('French Bulldog', 'non-sporting', 'frenchie'), // AKC
  E('Poodle', 'non-sporting', 'poodle standard', 'poodle miniature', 'miniature poodle', 'standard poodle'), // AKC (Standard and Miniature; Toy Poodle is Toy)
  E('Chow Chow', 'non-sporting'), // AKC
  E('Dalmatian', 'non-sporting'), // AKC
  E('Chinese Shar-Pei', 'non-sporting', 'chinese shar pei', 'shar pei', 'sharpei'), // AKC
  E('American Eskimo Dog', 'non-sporting', 'american eskimo', 'eskimo dog'), // AKC
  E('Xoloitzcuintli', 'non-sporting', 'xolo', 'mexican hairless'), // AKC (verified by search)
  E('Boston Terrier', 'non-sporting'), // AKC (Non-Sporting, despite the name)
  E('Bichon Frise', 'non-sporting'), // AKC
  E('Shiba Inu', 'non-sporting'), // AKC
  E('Lhasa Apso', 'non-sporting'), // AKC
  E('Keeshond', 'non-sporting'), // AKC
  E('Schipperke', 'non-sporting'), // AKC

  // ---- Recognised breeds or types with NO matching group ('unknown' on purpose) ----
  E('American Bulldog', 'unknown'), // NONE: AKC Foundation Stock only (verified by search); UKC Guardian has no value in our set
  E('American Bully', 'unknown'), // NONE: not AKC; breed-registry group not verified
  E('Olde English Bulldogge', 'unknown', 'olde english bulldog', 'old english bulldog', 'old english bulldogge'), // NONE: UKC Guardian (verified by search), no matching value
  E('Victorian Bulldog', 'unknown'), // NONE: not AKC
  E('Alaskan Husky', 'unknown', 'husky alaskan'), // NONE: sled-dog landrace, not AKC
  E('Feist', 'unknown', 'treeing feist', 'mountain feist'), // NONE: UKC splits it (Mountain Feist Terrier, Treeing Feist Scenthound), shelter text does not say which
]
