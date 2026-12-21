import { prisma } from '../src/lib/prisma.js';
const DEFAULTS = [
  ['Private Pool','private-pool','luxury','🏊'],['Air Conditioning','air-conditioning','comfort','❄️'],
  ['WiFi','wifi','essentials','📶'],['Parking','parking','essentials','🅿️'],
  ['Kitchen / Cook','kitchen-cook','food','🍳'],['BBQ','bbq','outdoor','🔥'],
  ['Bonfire','bonfire','outdoor','🏕️'],['Indoor Games','indoor-games','entertainment','🎲'],
  ['DJ / Music System','dj-music','entertainment','🎵'],['Power Backup','power-backup','essentials','🔋'],
  ['Garden','garden','outdoor','🌿'],['Lawn','lawn','outdoor','🌱'],
  ['Farm Activities','farm-activities','outdoor','🚜'],['Pet Friendly','pet-friendly','pets','🐕'],
  ['Hot Water','hot-water','comfort','🚿'],['TV','tv','entertainment','📺'],
];
async function main() {
  await prisma.farmhouseAmenity.deleteMany({});
  await prisma.amenity.deleteMany({});
  for (const [name, slug, category, icon] of DEFAULTS) {
    await prisma.amenity.upsert({ where: { slug }, update: {}, create: { name, slug, category, icon } });
  }
  console.log('seeded', await prisma.amenity.count());
}
main().finally(() => prisma.$disconnect());
