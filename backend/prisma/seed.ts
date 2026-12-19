import dotenv from 'dotenv';
import {
  AcquisitionSource,
  AdministrationRoute,
  BirthType,
  BreedingMethod,
  BreedingOutcome,
  DeathCauseCategory,
  DeliveryType,
  FinancialClassification,
  GoatSex,
  GoatStatus,
  HealthCaseStatus,
  HealthSeverity,
  KidBirthStatus,
  Language,
  NotificationAlertType,
  NotificationStatus,
  PaymentMethod,
  PregnancyCheckMethod,
  PregnancyStatus,
  Prisma,
  PrismaClient,
  ReminderCategory,
  ReminderPriority,
  ReminderStatus,
  TransactionCategory,
  TransactionType,
  UserRole,
  WeightMethod,
} from '@prisma/client';
import { hashPassword } from '../src/utils/crypto.js';

dotenv.config();

const prisma = new PrismaClient();

function d(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`);
}

async function main() {
  if (
    process.env.NODE_ENV === 'production' &&
    !process.env.SEED_DEFAULT_PASSWORD
  ) {
    throw new Error(
      'Refusing to seed default development passwords in production without SEED_DEFAULT_PASSWORD'
    );
  }

  const devPassword =
    process.env.SEED_DEFAULT_PASSWORD || 'AgaroFarmDev2026!';
  const adminPassword =
    process.env.SEED_ADMIN_PASSWORD || devPassword;
  const passwordHash = await hashPassword(devPassword);
  const adminPasswordHash = await hashPassword(adminPassword);

  await prisma.$transaction(async (tx) => {
    // 1. Farm Settings
    await tx.farmSetting.upsert({
      where: { id: 'primary' },
      update: {
        gestationDays: 150,
        weaningAgeDays: 90,
        reminderLeadDays: 7,
      },
      create: {
        id: 'primary',
        farmName: 'Agaro Highland Goat Farm',
        farmNameAm: 'የአጋሮ የፍየል እርባታ',
        location: 'Agaro, Jimma Zone, Oromia, Ethiopia',
        timezone: 'Africa/Addis_Ababa',
        currency: 'ETB',
        weightUnit: 'KG',
        defaultLanguage: Language.EN,
        gestationDays: 150,
        weaningAgeDays: 90,
        reminderLeadDays: 7,
      },
    });

    // 2. Staff Users
    const adminUser = await tx.user.upsert({
      where: { email: 'admin@agarogoatfarm.et' },
      update: process.env.SEED_ADMIN_PASSWORD
        ? { passwordHash: adminPasswordHash, isActive: true }
        : {},
      create: {
        id: 'seed-user-admin',
        fullName: 'Kebede Tadesse (Farm Admin)',
        email: 'admin@agarogoatfarm.et',
        phone: '+251911223344',
        passwordHash: adminPasswordHash,
        role: UserRole.ADMIN,
        preferredLang: Language.EN,
      },
    });

    const managerUser = await tx.user.upsert({
      where: { email: 'manager@agarogoatfarm.et' },
      update: {},
      create: {
        id: 'seed-user-manager',
        fullName: 'Chaltu Bekele (Herd Manager)',
        email: 'manager@agarogoatfarm.et',
        phone: '+251922334455',
        passwordHash,
        role: UserRole.MANAGER,
        preferredLang: Language.AM,
      },
    });

    const vetUser = await tx.user.upsert({
      where: { email: 'vet@agarogoatfarm.et' },
      update: {},
      create: {
        id: 'seed-user-vet',
        fullName: 'Dr. Dawit Tesfaye (Veterinarian)',
        email: 'vet@agarogoatfarm.et',
        phone: '+251933445566',
        passwordHash,
        role: UserRole.VETERINARIAN,
        preferredLang: Language.EN,
      },
    });

    const attendantUser = await tx.user.upsert({
      where: { email: 'attendant@agarogoatfarm.et' },
      update: {},
      create: {
        id: 'seed-user-attendant',
        fullName: 'Gemechu Alemu (Barn Attendant)',
        email: 'attendant@agarogoatfarm.et',
        phone: '+251944556677',
        passwordHash,
        role: UserRole.ATTENDANT,
        preferredLang: Language.AM,
      },
    });

    // 3. Foundation Herd (unknown parents allowed safely)
    const abdi = await tx.goat.upsert({
      where: { tagNumber: 'GOAT-0001' },
      update: {},
      create: {
        id: 'seed-goat-abdi',
        name: 'Abdi',
        tagNumber: 'GOAT-0001',
        sex: GoatSex.MALE,
        breed: 'Boer × Local Cross',
        dateOfBirth: d('2023-03-10'),
        isBirthDateEstimated: true,
        acquisitionDate: d('2024-01-15'),
        acquisitionSource: AcquisitionSource.PURCHASED,
        acquisitionSourceDetail: 'Jimma Agricultural Breeding Center',
        acquisitionPriceEtb: new Prisma.Decimal('9500.00'),
        initialWeightKg: new Prisma.Decimal('42.50'),
        status: GoatStatus.ACTIVE,
        penName: 'Breeding Pen A',
        motherId: null,
        fatherId: null,
        notes: 'Primary breeding sire with strong growth genetics.',
      },
    });

    const biftu = await tx.goat.upsert({
      where: { tagNumber: 'GOAT-0002' },
      update: {},
      create: {
        id: 'seed-goat-biftu',
        name: 'Biftu',
        tagNumber: 'GOAT-0002',
        sex: GoatSex.FEMALE,
        breed: 'Hararghe Highland',
        dateOfBirth: d('2023-05-01'),
        isBirthDateEstimated: true,
        acquisitionDate: d('2024-02-10'),
        acquisitionSource: AcquisitionSource.PURCHASED,
        acquisitionSourceDetail: 'Agaro Livestock Market',
        acquisitionPriceEtb: new Prisma.Decimal('7200.00'),
        initialWeightKg: new Prisma.Decimal('29.00'),
        status: GoatStatus.PREGNANT,
        penName: 'Maternity Pen B',
        motherId: null,
        fatherId: null,
        notes: 'High-fertility doe; second gestation.',
      },
    });

    const korme = await tx.goat.upsert({
      where: { tagNumber: 'GOAT-0003' },
      update: {},
      create: {
        id: 'seed-goat-korme',
        name: 'Korme',
        tagNumber: 'GOAT-0003',
        sex: GoatSex.FEMALE,
        breed: 'Woyto-Guji',
        dateOfBirth: d('2024-01-12'),
        isBirthDateEstimated: false,
        acquisitionDate: d('2024-06-05'),
        acquisitionSource: AcquisitionSource.PURCHASED,
        acquisitionSourceDetail: 'Bonga Breeder Cooperative',
        acquisitionPriceEtb: new Prisma.Decimal('6800.00'),
        initialWeightKg: new Prisma.Decimal('24.80'),
        status: GoatStatus.LACTATING,
        penName: 'Lactation Pen D',
        motherId: null,
        fatherId: null,
        notes: 'Good milk yield; currently nursing kid.',
      },
    });

    const lelistu = await tx.goat.upsert({
      where: { tagNumber: 'GOAT-0004' },
      update: {},
      create: {
        id: 'seed-goat-lelistu',
        name: 'Lelistu',
        tagNumber: 'GOAT-0004',
        sex: GoatSex.FEMALE,
        breed: 'Arsi-Bale',
        dateOfBirth: d('2024-03-18'),
        isBirthDateEstimated: true,
        acquisitionDate: d('2025-11-20'),
        acquisitionSource: AcquisitionSource.PURCHASED,
        acquisitionSourceDetail: 'Gomma Smallholder Farm',
        acquisitionPriceEtb: new Prisma.Decimal('7500.00'),
        initialWeightKg: new Prisma.Decimal('26.40'),
        status: GoatStatus.QUARANTINE,
        penName: 'Quarantine Bay',
        motherId: null,
        fatherId: null,
        notes: 'Recently acquired; under observation and antibiotic course.',
      },
    });

    // Preserved Sold & Deceased Goats (never permanently deleted)
    const dabaSold = await tx.goat.upsert({
      where: { tagNumber: 'GOAT-0005' },
      update: {},
      create: {
        id: 'seed-goat-daba-sold',
        name: 'Daba',
        tagNumber: 'GOAT-0005',
        sex: GoatSex.CASTRATED,
        breed: 'Central Highland',
        dateOfBirth: d('2024-02-01'),
        isBirthDateEstimated: true,
        acquisitionDate: d('2024-07-01'),
        acquisitionSource: AcquisitionSource.EXCHANGE,
        acquisitionSourceDetail: 'Local smallholder exchange',
        initialWeightKg: new Prisma.Decimal('22.00'),
        status: GoatStatus.SOLD,
        penName: 'Fattening Pen E',
        soldAt: d('2026-08-14'),
        notes: 'Sold for Eid holiday market at 41.0 kg.',
      },
    });

    const chaltuDeceased = await tx.goat.upsert({
      where: { tagNumber: 'GOAT-0006' },
      update: {},
      create: {
        id: 'seed-goat-chaltu-deceased',
        name: 'Chaltu',
        tagNumber: 'GOAT-0006',
        sex: GoatSex.FEMALE,
        breed: 'Hararghe Highland',
        dateOfBirth: d('2024-04-04'),
        isBirthDateEstimated: false,
        acquisitionDate: d('2024-08-12'),
        acquisitionSource: AcquisitionSource.GIFT,
        acquisitionSourceDetail: 'Oromia Livestock Extension',
        initialWeightKg: new Prisma.Decimal('19.50'),
        status: GoatStatus.DECEASED,
        penName: 'Quarantine Bay',
        deceasedAt: d('2026-05-03'),
        notes: 'Historical mortality record preserved for herd analytics.',
      },
    });

    // 4. Second-Generation Offspring (Multiple kids per mother & father)
    const tulu = await tx.goat.upsert({
      where: { tagNumber: 'GOAT-0007' },
      update: {},
      create: {
        id: 'seed-goat-tulu',
        name: 'Tulu',
        tagNumber: 'GOAT-0007',
        sex: GoatSex.MALE,
        breed: 'Boer × Hararghe Cross',
        dateOfBirth: d('2025-09-12'),
        isBirthDateEstimated: false,
        acquisitionDate: d('2025-09-12'),
        acquisitionSource: AcquisitionSource.BORN_ON_FARM,
        initialWeightKg: new Prisma.Decimal('3.20'),
        status: GoatStatus.ACTIVE,
        penName: 'Growing Pen C',
        motherId: biftu.id,
        fatherId: abdi.id,
        notes: 'Twin buck kid from Biftu × Abdi.',
      },
    });

    const ayantu = await tx.goat.upsert({
      where: { tagNumber: 'GOAT-0008' },
      update: {},
      create: {
        id: 'seed-goat-ayantu',
        name: 'Ayantu',
        tagNumber: 'GOAT-0008',
        sex: GoatSex.FEMALE,
        breed: 'Boer × Hararghe Cross',
        dateOfBirth: d('2025-09-12'),
        isBirthDateEstimated: false,
        acquisitionDate: d('2025-09-12'),
        acquisitionSource: AcquisitionSource.BORN_ON_FARM,
        initialWeightKg: new Prisma.Decimal('2.95'),
        status: GoatStatus.ACTIVE,
        penName: 'Growing Pen C',
        motherId: biftu.id,
        fatherId: abdi.id,
        notes: 'Twin doe kid from Biftu × Abdi; future breeding replacement.',
      },
    });

    const bona = await tx.goat.upsert({
      where: { tagNumber: 'GOAT-0009' },
      update: {},
      create: {
        id: 'seed-goat-bona',
        name: 'Bona',
        tagNumber: 'GOAT-0009',
        sex: GoatSex.MALE,
        breed: 'Boer × Woyto-Guji Cross',
        dateOfBirth: d('2026-10-18'),
        isBirthDateEstimated: false,
        acquisitionDate: d('2026-10-18'),
        acquisitionSource: AcquisitionSource.BORN_ON_FARM,
        initialWeightKg: new Prisma.Decimal('3.10'),
        status: GoatStatus.ACTIVE,
        penName: 'Lactation Pen D',
        motherId: korme.id,
        fatherId: abdi.id,
        notes: 'Nursing buck kid from Korme × Abdi.',
      },
    });

    // Kid with known mother, unknown father
    await tx.goat.upsert({
      where: { tagNumber: 'GOAT-0010' },
      update: {},
      create: {
        id: 'seed-goat-gadise',
        name: 'Gadise',
        tagNumber: 'GOAT-0010',
        sex: GoatSex.FEMALE,
        breed: 'Woyto-Guji',
        dateOfBirth: d('2025-11-05'),
        isBirthDateEstimated: false,
        acquisitionDate: d('2025-11-05'),
        acquisitionSource: AcquisitionSource.BORN_ON_FARM,
        initialWeightKg: new Prisma.Decimal('2.70'),
        status: GoatStatus.ACTIVE,
        penName: 'Growing Pen C',
        motherId: korme.id,
        fatherId: null,
        notes: 'Conceived prior to farm arrival; father unknown.',
      },
    });

    // Synchronize auto-incrementing Goat ID sequence above seeded tags (next will be GOAT-0011)
    await tx.goatIdSequence.upsert({
      where: { id: 'GOAT' },
      update: { lastValue: 10 },
      create: { id: 'GOAT', prefix: 'GOAT', lastValue: 10 },
    });

    // 6. Breeding & Pregnancy Records
    const breedingPast = await tx.breedingRecord.upsert({
      where: { id: 'seed-breeding-biftu-2025' },
      update: {},
      create: {
        id: 'seed-breeding-biftu-2025',
        doeId: biftu.id,
        sireId: abdi.id,
        breedingMethod: BreedingMethod.NATURAL,
        breedingDate: d('2025-04-15'),
        expectedCheckDate: d('2025-05-20'),
        expectedDueDate: d('2025-09-12'),
        outcome: BreedingOutcome.CONCEIVED,
        recordedById: managerUser.id,
        notes: 'Observed successful mating in Breeding Pen A.',
      },
    });

    const pregnancyPast = await tx.pregnancyRecord.upsert({
      where: { id: 'seed-pregnancy-biftu-2025' },
      update: {},
      create: {
        id: 'seed-pregnancy-biftu-2025',
        goatId: biftu.id,
        breedingRecordId: breedingPast.id,
        checkDate: d('2025-05-25'),
        confirmationMethod: PregnancyCheckMethod.PALPATION,
        status: PregnancyStatus.COMPLETED,
        estimatedFetusCount: 2,
        expectedKiddingDate: d('2025-09-12'),
        checkedById: vetUser.id,
        notes: 'Confirmed twin gestation.',
      },
    });

    const breedingCurrent = await tx.breedingRecord.upsert({
      where: { id: 'seed-breeding-biftu-2026' },
      update: {},
      create: {
        id: 'seed-breeding-biftu-2026',
        doeId: biftu.id,
        sireId: abdi.id,
        breedingMethod: BreedingMethod.NATURAL,
        breedingDate: d('2026-08-25'),
        expectedCheckDate: d('2026-09-30'),
        expectedDueDate: d('2027-01-22'),
        outcome: BreedingOutcome.CONCEIVED,
        recordedById: managerUser.id,
        notes: 'Second cycle mating.',
      },
    });

    await tx.pregnancyRecord.upsert({
      where: { id: 'seed-pregnancy-biftu-2026' },
      update: {},
      create: {
        id: 'seed-pregnancy-biftu-2026',
        goatId: biftu.id,
        breedingRecordId: breedingCurrent.id,
        checkDate: d('2026-10-05'),
        confirmationMethod: PregnancyCheckMethod.ULTRASOUND,
        status: PregnancyStatus.CONFIRMED,
        estimatedFetusCount: 2,
        expectedKiddingDate: d('2027-01-22'),
        checkedById: vetUser.id,
        notes: 'Moved to Maternity Pen B for pre-kidding supplementation.',
      },
    });

    const breedingKorme = await tx.breedingRecord.upsert({
      where: { id: 'seed-breeding-korme-2026' },
      update: {},
      create: {
        id: 'seed-breeding-korme-2026',
        doeId: korme.id,
        sireId: abdi.id,
        breedingMethod: BreedingMethod.NATURAL,
        breedingDate: d('2026-05-21'),
        expectedDueDate: d('2026-10-18'),
        outcome: BreedingOutcome.CONCEIVED,
        recordedById: managerUser.id,
      },
    });

    // 7. Birth & Kid Records
    const birthBiftu2025 = await tx.birthRecord.upsert({
      where: { id: 'seed-birth-biftu-2025' },
      update: {},
      create: {
        id: 'seed-birth-biftu-2025',
        motherId: biftu.id,
        fatherId: abdi.id,
        breedingRecordId: breedingPast.id,
        pregnancyRecordId: pregnancyPast.id,
        kiddingDate: d('2025-09-12'),
        birthType: BirthType.TWINS,
        deliveryType: DeliveryType.NORMAL,
        totalKidsBorn: 2,
        liveKidsCount: 2,
        stillbornCount: 0,
        attendedById: vetUser.id,
        notes: 'Healthy twin delivery; both kids stood within 20 minutes.',
      },
    });

    await tx.kidRecord.upsert({
      where: { kidTagNumber: 'GOAT-0007' },
      update: {},
      create: {
        id: 'seed-kid-tulu',
        birthRecordId: birthBiftu2025.id,
        kidTagNumber: 'GOAT-0007',
        kidGoatId: tulu.id,
        temporaryName: 'Tulu',
        sex: GoatSex.MALE,
        birthWeightKg: new Prisma.Decimal('3.20'),
        birthStatus: KidBirthStatus.ALIVE,
        colostrumGiven: true,
        weaningDate: d('2025-12-11'),
        weaningWeightKg: new Prisma.Decimal('12.40'),
      },
    });

    await tx.kidRecord.upsert({
      where: { kidTagNumber: 'GOAT-0008' },
      update: {},
      create: {
        id: 'seed-kid-ayantu',
        birthRecordId: birthBiftu2025.id,
        kidTagNumber: 'GOAT-0008',
        kidGoatId: ayantu.id,
        temporaryName: 'Ayantu',
        sex: GoatSex.FEMALE,
        birthWeightKg: new Prisma.Decimal('2.95'),
        birthStatus: KidBirthStatus.ALIVE,
        colostrumGiven: true,
        weaningDate: d('2025-12-11'),
        weaningWeightKg: new Prisma.Decimal('11.80'),
      },
    });

    const birthKorme2026 = await tx.birthRecord.upsert({
      where: { id: 'seed-birth-korme-2026' },
      update: {},
      create: {
        id: 'seed-birth-korme-2026',
        motherId: korme.id,
        fatherId: abdi.id,
        breedingRecordId: breedingKorme.id,
        kiddingDate: d('2026-10-18'),
        birthType: BirthType.SINGLE,
        deliveryType: DeliveryType.NORMAL,
        totalKidsBorn: 1,
        liveKidsCount: 1,
        stillbornCount: 0,
        attendedById: attendantUser.id,
        notes: 'Single buck kid delivered smoothly.',
      },
    });

    await tx.kidRecord.upsert({
      where: { kidTagNumber: 'GOAT-0009' },
      update: {},
      create: {
        id: 'seed-kid-bona',
        birthRecordId: birthKorme2026.id,
        kidTagNumber: 'GOAT-0009',
        kidGoatId: bona.id,
        temporaryName: 'Bona',
        sex: GoatSex.MALE,
        birthWeightKg: new Prisma.Decimal('3.10'),
        birthStatus: KidBirthStatus.ALIVE,
        colostrumGiven: true,
      },
    });

    // 8. Health & Treatment Records
    const healthCase = await tx.healthRecord.upsert({
      where: { id: 'seed-health-lelistu-1' },
      update: {},
      create: {
        id: 'seed-health-lelistu-1',
        goatId: lelistu.id,
        recordedAt: new Date('2026-12-10T08:30:00.000Z'),
        symptomSummary: 'Mild nasal discharge, reduced appetite, slight cough',
        diagnosis: 'Suspected bacterial respiratory infection',
        severity: HealthSeverity.MODERATE,
        temperatureC: new Prisma.Decimal('40.3'),
        quarantineRequired: true,
        status: HealthCaseStatus.UNDER_TREATMENT,
        recordedById: vetUser.id,
        notes: 'Isolated in Quarantine Bay upon intake screening.',
      },
    });

    const treatment = await tx.treatmentRecord.upsert({
      where: { id: 'seed-treatment-lelistu-1' },
      update: {},
      create: {
        id: 'seed-treatment-lelistu-1',
        goatId: lelistu.id,
        healthRecordId: healthCase.id,
        medicationName: 'Oxytetracycline 20% LA',
        activeIngredient: 'Oxytetracycline',
        dosage: '3.0 mL',
        route: AdministrationRoute.INTRAMUSCULAR,
        frequency: 'Single dose repeated after 48h',
        startDate: d('2026-12-10'),
        endDate: d('2026-12-12'),
        withdrawalDays: 21,
        withdrawalUntil: d('2027-01-02'),
        costEtb: new Prisma.Decimal('450.00'),
        administeredById: vetUser.id,
        notes: 'Monitor rectal temperature daily.',
      },
    });

    // 9. Vaccinations
    const vaccination = await tx.vaccinationRecord.upsert({
      where: { id: 'seed-vax-biftu-ppr' },
      update: {},
      create: {
        id: 'seed-vax-biftu-ppr',
        goatId: biftu.id,
        vaccineName: 'NVI PPR Live Attenuated',
        diseaseTarget: 'Peste des Petits Ruminants (PPR)',
        batchNumber: 'NVI-PPR-2604',
        manufacturer: 'National Veterinary Institute (Bishoftu)',
        dosage: '1.0 mL SC',
        administeredDate: d('2026-06-15'),
        nextDueDate: d('2027-06-15'),
        campaignName: 'Agaro Rainy-Season Herd Immunization',
        costEtb: new Prisma.Decimal('120.00'),
        administeredById: vetUser.id,
      },
    });

    await tx.vaccinationRecord.upsert({
      where: { id: 'seed-vax-abdi-ccpp' },
      update: {},
      create: {
        id: 'seed-vax-abdi-ccpp',
        goatId: abdi.id,
        vaccineName: 'NVI CCPP Inactivated',
        diseaseTarget: 'Contagious Caprine Pleuropneumonia (CCPP)',
        batchNumber: 'NVI-CCPP-2602',
        manufacturer: 'National Veterinary Institute (Bishoftu)',
        dosage: '1.0 mL SC',
        administeredDate: d('2026-07-01'),
        nextDueDate: d('2027-01-01'),
        campaignName: 'Breeding Stock Biosecurity Check',
        costEtb: new Prisma.Decimal('140.00'),
        administeredById: vetUser.id,
      },
    });

    // 10. Deworming
    const deworming = await tx.dewormingRecord.upsert({
      where: { id: 'seed-deworm-tulu-1' },
      update: {},
      create: {
        id: 'seed-deworm-tulu-1',
        goatId: tulu.id,
        productName: 'Albendazole 300mg Bolus',
        activeIngredient: 'Albendazole',
        parasiteTarget: 'Gastrointestinal nematodes & liver fluke',
        dosage: '1 bolus oral',
        famachaScore: 2,
        bodyConditionScore: new Prisma.Decimal('3.0'),
        administeredDate: d('2026-09-20'),
        nextDueDate: d('2026-12-20'),
        costEtb: new Prisma.Decimal('85.00'),
        administeredById: vetUser.id,
        notes: 'Post-rainy season parasite control.',
      },
    });

    // 11. Feeding Records (both pen-level and individual across feed & water categories)
    const feedingPen = await tx.feedingRecord.upsert({
      where: { id: 'seed-feed-pen-b-1' },
      update: {},
      create: {
        id: 'seed-feed-pen-b-1',
        goatId: null,
        penGroup: 'Maternity Pen B',
        feedingDate: d('2026-12-16'),
        feedType: 'CONCENTRATES',
        forageSource: 'Chopped Napier grass & Desho hay',
        concentrateType: 'Wheat bran + noug seed cake (2:1)',
        quantity: new Prisma.Decimal('18.50'),
        unit: 'KG',
        quantityKg: new Prisma.Decimal('18.50'),
        unitCostEtb: new Prisma.Decimal('32.00'),
        totalCostEtb: new Prisma.Decimal('592.00'),
        recordedById: attendantUser.id,
        notes: 'Morning and late-afternoon split feeding.',
      },
    });

    await tx.feedingRecord.upsert({
      where: { id: 'seed-feed-abdi-1' },
      update: {},
      create: {
        id: 'seed-feed-abdi-1',
        goatId: abdi.id,
        penGroup: 'Breeding Pen A',
        feedingDate: d('2026-12-16'),
        feedType: 'MINERAL_SUPPLEMENTS',
        forageSource: 'Fresh Alfalfa & Rhodes hay',
        concentrateType: 'Maize + noug cake + mineral lick',
        quantity: new Prisma.Decimal('2400.00'),
        unit: 'G',
        quantityKg: new Prisma.Decimal('2.40'),
        unitCostEtb: new Prisma.Decimal('40.00'),
        totalCostEtb: new Prisma.Decimal('96.00'),
        recordedById: attendantUser.id,
      },
    });

    const additionalFeedings = [
      {
        id: 'seed-feed-green-grass-1',
        goatId: null,
        penGroup: 'Growing Pen C',
        feedingDate: d('2026-12-17'),
        feedType: 'GREEN_GRASS',
        forageSource: 'Fresh cut elephant / Napier grass',
        concentrateType: null,
        quantity: '24.00',
        unit: 'KG',
        quantityKg: '24.00',
        totalCostEtb: '120.00',
        notes: 'Morning fresh forage ration.',
      },
      {
        id: 'seed-feed-tree-leaves-1',
        goatId: null,
        penGroup: 'Lactation Pen D',
        feedingDate: d('2026-12-17'),
        feedType: 'TREE_LEAVES',
        forageSource: 'Acacia & Sesbania sesban browse',
        concentrateType: null,
        quantity: '6.00',
        unit: 'BUNDLES',
        quantityKg: '6.00',
        totalCostEtb: '90.00',
        notes: 'High-protein browse supplement for lactating does.',
      },
      {
        id: 'seed-feed-hay-1',
        goatId: null,
        penGroup: 'Quarantine Bay',
        feedingDate: d('2026-12-17'),
        feedType: 'HAY',
        forageSource: 'Sun-cured Rhodes grass hay',
        concentrateType: null,
        quantity: '2.00',
        unit: 'BALES',
        quantityKg: '2.00',
        totalCostEtb: '240.00',
        notes: 'Dry roughage for recovery pen.',
      },
      {
        id: 'seed-feed-water-1',
        goatId: null,
        penGroup: 'Maternity Pen B',
        feedingDate: d('2026-12-17'),
        feedType: 'CLEAN_WATER',
        forageSource: 'Filtered borehole drinking water',
        concentrateType: null,
        quantity: '45.00',
        unit: 'LITERS',
        quantityKg: '45.00',
        totalCostEtb: null,
        notes: 'Troughs scrubbed and refilled twice daily.',
      },
    ];

    for (const f of additionalFeedings) {
      await tx.feedingRecord.upsert({
        where: { id: f.id },
        update: {},
        create: {
          id: f.id,
          goatId: f.goatId,
          penGroup: f.penGroup,
          feedingDate: f.feedingDate,
          feedType: f.feedType,
          forageSource: f.forageSource,
          concentrateType: f.concentrateType,
          quantity: new Prisma.Decimal(f.quantity),
          unit: f.unit,
          quantityKg: new Prisma.Decimal(f.quantityKg),
          totalCostEtb: f.totalCostEtb ? new Prisma.Decimal(f.totalCostEtb) : null,
          recordedById: attendantUser.id,
          notes: f.notes,
        },
      });
    }

    // 12. Weight Records
    const weightEntries = [
      {
        id: 'seed-weight-abdi-1',
        goatId: abdi.id,
        measuredAt: d('2026-06-01'),
        weightKg: '49.50',
        bcs: '3.5',
        schedule: 'MONTHLY',
      },
      {
        id: 'seed-weight-abdi-2',
        goatId: abdi.id,
        measuredAt: d('2026-12-01'),
        weightKg: '52.00',
        bcs: '3.5',
        schedule: 'MONTHLY',
      },
      {
        id: 'seed-weight-biftu-1',
        goatId: biftu.id,
        measuredAt: d('2026-12-01'),
        weightKg: '34.50',
        bcs: '3.0',
        schedule: 'MONTHLY',
      },
      {
        id: 'seed-weight-korme-1',
        goatId: korme.id,
        measuredAt: d('2026-10-20'),
        weightKg: '29.40',
        bcs: '3.0',
        schedule: 'ROUTINE',
      },
      {
        id: 'seed-weight-korme-2',
        goatId: korme.id,
        measuredAt: d('2026-12-01'),
        weightKg: '30.60',
        bcs: '3.0',
        schedule: 'MONTHLY',
      },
      {
        id: 'seed-weight-tulu-1',
        goatId: tulu.id,
        measuredAt: d('2026-12-01'),
        weightKg: '22.80',
        bcs: '3.0',
        schedule: 'MONTHLY',
      },
      {
        id: 'seed-weight-bona-1',
        goatId: bona.id,
        measuredAt: d('2026-10-18'),
        weightKg: '3.10',
        bcs: '3.0',
        schedule: 'INITIAL',
      },
      {
        id: 'seed-weight-bona-2',
        goatId: bona.id,
        measuredAt: d('2026-11-18'),
        weightKg: '5.80',
        bcs: '3.5',
        schedule: 'WEEKLY',
      },
      {
        id: 'seed-weight-bona-3',
        goatId: bona.id,
        measuredAt: d('2026-12-16'),
        weightKg: '8.40',
        bcs: '3.5',
        schedule: 'WEEKLY',
      },
    ];

    for (const w of weightEntries) {
      await tx.weightRecord.upsert({
        where: { id: w.id },
        update: {},
        create: {
          id: w.id,
          goatId: w.goatId,
          measuredAt: w.measuredAt,
          weightKg: new Prisma.Decimal(w.weightKg),
          bodyConditionScore: new Prisma.Decimal(w.bcs),
          measurementMethod: WeightMethod.DIGITAL_SCALE,
          measurementSchedule: w.schedule,
          recordedById: attendantUser.id,
        },
      });
    }

    // 13. Death Record (preserving goat AGF-2024-0006)
    await tx.deathRecord.upsert({
      where: { goatId: chaltuDeceased.id },
      update: {},
      create: {
        id: 'seed-death-chaltu',
        goatId: chaltuDeceased.id,
        deathDate: d('2026-05-03'),
        causeCategory: DeathCauseCategory.PARASITE,
        causeDetail: 'Severe acute haemonchosis detected post-arrival',
        necropsyPerformed: true,
        necropsyFindings: 'Pale mucous membranes and heavy abomasal worm burden',
        disposalMethod: 'Deep burial with quicklime away from water sources',
        estimatedLossEtb: new Prisma.Decimal('6500.00'),
        recordedById: vetUser.id,
        notes: 'Triggered updated intake deworming quarantine protocol.',
      },
    });

    // 14. Financial Transactions
    await tx.financialTransaction.upsert({
      where: { id: 'seed-fin-sale-daba' },
      update: {},
      create: {
        id: 'seed-fin-sale-daba',
        transactionDate: d('2026-08-14'),
        type: TransactionType.INCOME,
        category: TransactionCategory.GOAT_SALE,
        classification: FinancialClassification.OPERATING_INCOME,
        amountEtb: new Prisma.Decimal('14500.00'),
        currency: 'ETB',
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        referenceNumber: 'CBE-AG-88241',
        counterparty: 'Agaro Meat & Livestock Cooperative',
        goatId: dabaSold.id,
        recordedById: managerUser.id,
        description: 'Sale of fattened wether Daba (GOAT-0005)',
      },
    });

    await tx.financialTransaction.upsert({
      where: { id: 'seed-fin-feed-pen-b' },
      update: {},
      create: {
        id: 'seed-fin-feed-pen-b',
        transactionDate: d('2026-12-16'),
        type: TransactionType.EXPENSE,
        category: TransactionCategory.FEED,
        classification: FinancialClassification.CASH_EXPENSE,
        amountEtb: new Prisma.Decimal('592.00'),
        currency: 'ETB',
        paymentMethod: PaymentMethod.CASH,
        counterparty: 'Agaro Agro-Feed Store',
        feedingRecordId: feedingPen.id,
        recordedById: attendantUser.id,
        description: 'Maternity Pen B daily ration cost',
      },
    });

    await tx.financialTransaction.upsert({
      where: { id: 'seed-fin-treatment-lelistu' },
      update: {},
      create: {
        id: 'seed-fin-treatment-lelistu',
        transactionDate: d('2026-12-10'),
        type: TransactionType.EXPENSE,
        category: TransactionCategory.VETERINARY,
        classification: FinancialClassification.CASH_EXPENSE,
        amountEtb: new Prisma.Decimal('450.00'),
        currency: 'ETB',
        paymentMethod: PaymentMethod.MOBILE_MONEY,
        counterparty: 'Jimma Vet Pharmacy',
        goatId: lelistu.id,
        treatmentId: treatment.id,
        recordedById: vetUser.id,
        description: 'Oxytetracycline treatment for GOAT-0004',
      },
    });

    await tx.financialTransaction.upsert({
      where: { id: 'seed-fin-vax-ppr' },
      update: {},
      create: {
        id: 'seed-fin-vax-ppr',
        transactionDate: d('2026-06-15'),
        type: TransactionType.EXPENSE,
        category: TransactionCategory.VACCINE,
        classification: FinancialClassification.CASH_EXPENSE,
        amountEtb: new Prisma.Decimal('120.00'),
        currency: 'ETB',
        paymentMethod: PaymentMethod.CASH,
        goatId: biftu.id,
        vaccinationId: vaccination.id,
        recordedById: vetUser.id,
        description: 'PPR vaccine dose for Biftu (GOAT-0002)',
      },
    });

    await tx.financialTransaction.upsert({
      where: { id: 'seed-fin-deworm-tulu' },
      update: {},
      create: {
        id: 'seed-fin-deworm-tulu',
        transactionDate: d('2026-09-20'),
        type: TransactionType.EXPENSE,
        category: TransactionCategory.DEWORMER,
        classification: FinancialClassification.CASH_EXPENSE,
        amountEtb: new Prisma.Decimal('85.00'),
        currency: 'ETB',
        paymentMethod: PaymentMethod.CASH,
        goatId: tulu.id,
        dewormingId: deworming.id,
        recordedById: vetUser.id,
        description: 'Albendazole deworming bolus for Tulu (GOAT-0007)',
      },
    });

    const extraFinanceSeeds = [
      {
        id: 'seed-fin-purchase-biftu',
        transactionDate: d('2024-02-10'),
        type: TransactionType.EXPENSE,
        category: TransactionCategory.GOAT_PURCHASE,
        classification: FinancialClassification.INVESTMENT,
        amountEtb: '7200.00',
        paymentMethod: PaymentMethod.CASH,
        referenceNumber: 'MKT-AG-2024-11',
        counterparty: 'Agaro Livestock Market',
        goatId: biftu.id,
        description: 'Breeding doe acquisition — Biftu (GOAT-0002)',
      },
      {
        id: 'seed-fin-construction-shed',
        transactionDate: d('2026-07-05'),
        type: TransactionType.EXPENSE,
        category: TransactionCategory.CONSTRUCTION,
        classification: FinancialClassification.INVESTMENT,
        amountEtb: '6500.00',
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        referenceNumber: 'CBE-CONS-4412',
        counterparty: 'Agaro Timber & Hardware',
        goatId: null,
        description: 'Raised slatted floor & corrugated roof upgrade for Maternity Pen B',
      },
      {
        id: 'seed-fin-kid-sale-dec',
        transactionDate: d('2026-11-22'),
        type: TransactionType.INCOME,
        category: TransactionCategory.KID_SALE,
        classification: FinancialClassification.OPERATING_INCOME,
        amountEtb: '4800.00',
        paymentMethod: PaymentMethod.MOBILE_MONEY,
        referenceNumber: 'TEL-774129',
        counterparty: 'Gomma Smallholder Cooperative',
        goatId: null,
        description: 'Sale of weaned breeding buck kid',
      },
      {
        id: 'seed-fin-other-income-manure',
        transactionDate: d('2026-12-05'),
        type: TransactionType.INCOME,
        category: TransactionCategory.OTHER,
        classification: FinancialClassification.OPERATING_INCOME,
        amountEtb: '950.00',
        paymentMethod: PaymentMethod.CASH,
        referenceNumber: 'REC-MAN-08',
        counterparty: 'Coffee Nursery Growers',
        goatId: null,
        description: 'Composted goat manure bags for Agaro coffee seedlings',
      },
      {
        id: 'seed-fin-labor-dec',
        transactionDate: d('2026-12-01'),
        type: TransactionType.EXPENSE,
        category: TransactionCategory.LABOR,
        classification: FinancialClassification.CASH_EXPENSE,
        amountEtb: '3800.00',
        paymentMethod: PaymentMethod.BANK_TRANSFER,
        referenceNumber: 'PAY-2026-12',
        counterparty: 'Farm Herding Staff',
        goatId: null,
        description: 'Monthly livestock caretaker & night-watch wages',
      },
      {
        id: 'seed-fin-medicine-stock',
        transactionDate: d('2026-11-12'),
        type: TransactionType.EXPENSE,
        category: TransactionCategory.MEDICINE,
        classification: FinancialClassification.CASH_EXPENSE,
        amountEtb: '780.00',
        paymentMethod: PaymentMethod.CASH,
        referenceNumber: 'VET-RX-309',
        counterparty: 'Jimma Vet Pharmacy',
        goatId: null,
        description: 'Oxytetracycline, antiseptic spray & multivitamin stock',
      },
      {
        id: 'seed-fin-transport-dec',
        transactionDate: d('2026-12-14'),
        type: TransactionType.EXPENSE,
        category: TransactionCategory.TRANSPORT,
        classification: FinancialClassification.CASH_EXPENSE,
        amountEtb: '650.00',
        paymentMethod: PaymentMethod.CASH,
        referenceNumber: 'TRN-1214',
        counterparty: 'Agaro Bajaj Freight',
        goatId: null,
        description: 'Hay & concentrate delivery from Agaro market',
      },
    ];

    for (const f of extraFinanceSeeds) {
      await tx.financialTransaction.upsert({
        where: { id: f.id },
        update: {},
        create: {
          id: f.id,
          transactionDate: f.transactionDate,
          type: f.type,
          category: f.category,
          classification: f.classification,
          amountEtb: new Prisma.Decimal(f.amountEtb),
          currency: 'ETB',
          paymentMethod: f.paymentMethod,
          referenceNumber: f.referenceNumber,
          counterparty: f.counterparty,
          goatId: f.goatId,
          recordedById: managerUser.id,
          description: f.description,
        },
      });
    }

    // 15. Reminders
    await tx.reminder.upsert({
      where: { id: 'seed-rem-biftu-kidding' },
      update: {},
      create: {
        id: 'seed-rem-biftu-kidding',
        title: 'Prepare maternity stall for Biftu (GOAT-0002)',
        titleAm: 'ለቢፍቱ (GOAT-0002) የመውለጃ ክፍል አዘጋጅ',
        description: 'Expected twin kidding window around 2027-01-22.',
        category: ReminderCategory.EXPECTED_KIDDING,
        priority: ReminderPriority.HIGH,
        dueDate: d('2027-01-15'),
        status: ReminderStatus.PENDING,
        goatId: biftu.id,
        assignedToId: attendantUser.id,
        createdById: vetUser.id,
        sourceTable: 'pregnancy_records',
        sourceRecordId: 'seed-pregnancy-biftu-2026',
      },
    });

    await tx.reminder.upsert({
      where: { id: 'seed-rem-tulu-deworm' },
      update: {},
      create: {
        id: 'seed-rem-tulu-deworm',
        title: 'Quarterly deworming due for Tulu (GOAT-0007)',
        titleAm: 'የቱሉ (GOAT-0007) የጥገኛ ትል ህክምና ቀጠሮ',
        category: ReminderCategory.DEWORMING,
        priority: ReminderPriority.MEDIUM,
        dueDate: d('2026-12-20'),
        status: ReminderStatus.PENDING,
        goatId: tulu.id,
        assignedToId: vetUser.id,
        createdById: vetUser.id,
        sourceTable: 'dewormings',
        sourceRecordId: deworming.id,
      },
    });

    await tx.reminder.upsert({
      where: { id: 'seed-rem-bona-wean' },
      update: {},
      create: {
        id: 'seed-rem-bona-wean',
        title: 'Weaning check for Bona (GOAT-0009)',
        titleAm: 'የቦና (GOAT-0009) ጡት መጣያ ክትትል',
        category: ReminderCategory.WEANING,
        priority: ReminderPriority.MEDIUM,
        dueDate: d('2027-01-16'),
        status: ReminderStatus.PENDING,
        goatId: bona.id,
        assignedToId: managerUser.id,
        createdById: managerUser.id,
        sourceTable: 'birth_records',
        sourceRecordId: birthKorme2026.id,
      },
    });

    await tx.reminder.upsert({
      where: { id: 'seed-rem-lelistu-withdrawal' },
      update: {},
      create: {
        id: 'seed-rem-lelistu-withdrawal',
        title: 'Oxytetracycline withdrawal ends for Lelistu (GOAT-0004)',
        titleAm: 'የለሊስቱ (GOAT-0004) የመድኃኒት ቆይታ ጊዜ ማብቂያ',
        category: ReminderCategory.WITHDRAWAL_END,
        priority: ReminderPriority.URGENT,
        dueDate: d('2027-01-02'),
        status: ReminderStatus.PENDING,
        goatId: lelistu.id,
        assignedToId: vetUser.id,
        createdById: vetUser.id,
        sourceTable: 'treatments',
        sourceRecordId: treatment.id,
      },
    });

    // 16. Smart Notification Preferences & Sample Resolved History
    for (const staff of [adminUser, managerUser, vetUser, attendantUser]) {
      await tx.notificationPreference.upsert({
        where: { userId: staff.id },
        update: {},
        create: {
          userId: staff.id,
          showOnDashboard: true,
          minPriority: ReminderPriority.LOW,
          deliveryLeadDays: 14,
          vaccinationLeadDays: 7,
          dewormingLeadDays: 7,
          healthExamLeadDays: 7,
        },
      });
    }

    await tx.farmNotification.upsert({
      where: { alertKey: 'SEED_HISTORY:RESOLVED_QUARANTINE:lelistu' },
      update: {},
      create: {
        id: 'seed-notif-history-1',
        alertKey: 'SEED_HISTORY:RESOLVED_QUARANTINE:lelistu',
        alertType: NotificationAlertType.SCHEDULED_HEALTH_EXAM,
        priority: ReminderPriority.HIGH,
        status: NotificationStatus.RESOLVED,
        title: 'Intake quarantine screening completed for Lelistu (GOAT-0004)',
        titleAm: 'ለለሊስቱ (GOAT-0004) የመግቢያ ለይቶ ማቆያ ምርመራ ተጠናቋል',
        message: 'Initial intake examination and respiratory isolation completed by farm veterinarian.',
        messageAm: 'የመግቢያ የጤና ምርመራ በእንስሳት ሐኪም ተጠናቋል።',
        goatId: lelistu.id,
        sourceTable: 'health_records',
        sourceRecordId: 'seed-health-lelistu',
        dueDate: d('2026-12-10'),
        resolvedAt: d('2026-12-11'),
        resolvedById: vetUser.id,
        resolutionNotes: 'Intake examination recorded and treatment course started.',
      },
    });

    // 17. Audit Log baseline entry
    await tx.auditLog.upsert({
      where: { id: 'seed-audit-init' },
      update: {},
      create: {
        id: 'seed-audit-init',
        userId: adminUser.id,
        action: 'DEVELOPMENT_SEED_INITIALIZED',
        entityType: 'System',
        metadata: {
          seededGoats: 10,
          currency: 'ETB',
        },
      },
    });
  });

  console.log(
    'AGFMS development seed completed: 4 staff users, 10 goats (including lineage, sold, and deceased records), and full operational sample data.'
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
