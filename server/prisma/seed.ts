import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Smart Stay PostgreSQL database...');

  const flatSeeds = [
    { flatNumber: 'A-101', wing: 'A', floor: 1 },
    { flatNumber: 'A-102', wing: 'A', floor: 1 },
    { flatNumber: 'B-201', wing: 'B', floor: 2 },
    { flatNumber: 'B-202', wing: 'B', floor: 2 },
    { flatNumber: 'C-301', wing: 'C', floor: 3 },
  ];

  const flatsByNum = new Map<string, string>();
  for (const f of flatSeeds) {
    const flat = await prisma.flat.upsert({
      where: { flatNumber: f.flatNumber },
      update: { wing: f.wing, floor: f.floor },
      create: f,
    });
    flatsByNum.set(flat.flatNumber, flat.id);
  }

  const adminPassHash = await bcrypt.hash('admin123', 10);
  const guardPinHash = await bcrypt.hash('4321', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@smartstay.app' },
    update: {},
    create: {
      fullName: 'Priya Menon',
      role: 'admin',
      email: 'admin@smartstay.app',
      passwordHash: adminPassHash,
      phone: '9800000002',
      isApproved: true,
    },
  });

  const guard = await prisma.user.upsert({
    where: { guardId: 'GRD-01' },
    update: {},
    create: {
      fullName: 'Rajesh Verma',
      role: 'guard',
      guardId: 'GRD-01',
      pinHash: guardPinHash,
      phone: '9800000001',
      isApproved: true,
    },
  });

  const flatA101 = flatsByNum.get('A-101')!;
  const flatB201 = flatsByNum.get('B-201')!;

  const existingRes1 = await prisma.user.findFirst({
    where: { role: 'resident', flatNumber: 'A-101', phone: '9876543210' },
  });
  const resident1 =
    existingRes1 ??
    (await prisma.user.create({
      data: {
        fullName: 'Ananya Sharma',
        role: 'resident',
        phone: '9876543210',
        flatId: flatA101,
        flatNumber: 'A-101',
        isApproved: true,
      },
    }));

  const existingRes2 = await prisma.user.findFirst({
    where: { role: 'resident', flatNumber: 'B-201', phone: '9811122233' },
  });
  const resident2 =
    existingRes2 ??
    (await prisma.user.create({
      data: {
        fullName: 'Vikram Rao',
        role: 'resident',
        phone: '9811122233',
        flatId: flatB201,
        flatNumber: 'B-201',
        isApproved: true,
      },
    }));

  const reqCount = await prisma.registrationRequest.count();
  if (reqCount === 0) {
    await prisma.registrationRequest.create({
      data: {
        fullName: 'Rohan Kulkarni',
        flatNumber: 'A-102',
        phone: '9822001122',
        status: 'pending',
      },
    });
  }

  const visitorCount = await prisma.visitor.count();
  if (visitorCount === 0) {
    const now = Date.now();
    await prisma.visitor.createMany({
      data: [
        {
          guestName: 'Meera Nair',
          guestPhone: '9845012345',
          flatId: flatA101,
          flatNumber: 'A-101',
          purpose: 'Family visit',
          entryType: 'code',
          preapprovalCode: '482910',
          codeExpiresAt: new Date(now + 24 * 60 * 60 * 1000),
          status: 'approved',
          createdBy: resident1.id,
          approvedBy: resident1.id,
        },
        {
          guestName: 'BlueDart Courier',
          guestPhone: '9810098100',
          flatId: flatA101,
          flatNumber: 'A-101',
          purpose: 'Parcel delivery',
          entryType: 'walkin',
          status: 'pending',
          createdBy: guard.id,
        },
        {
          guestName: 'Suresh Kumar',
          guestPhone: '9765432109',
          flatId: flatB201,
          flatNumber: 'B-201',
          purpose: 'Plumbing maintenance',
          entryType: 'walkin',
          status: 'inside',
          createdBy: guard.id,
          approvedBy: resident2.id,
          enteredAt: new Date(now - 60 * 60 * 1000),
        },
      ],
    });
  }

  const noticeCount = await prisma.notice.count();
  if (noticeCount === 0) {
    await prisma.notice.createMany({
      data: [
        {
          title: 'Annual Water Tank Cleaning Schedule',
          body: 'Overhead tank cleaning for Wing A and B will run Sunday 10:00 AM to 1:00 PM.',
          authorId: admin.id,
          authorName: admin.fullName,
        },
        {
          title: 'EV Charging Bay Survey Open',
          body: 'Please cast one vote per flat in the active community poll before Friday.',
          authorId: admin.id,
          authorName: admin.fullName,
        },
      ],
    });
  }

  const pollCount = await prisma.poll.count();
  if (pollCount === 0) {
    const poll = await prisma.poll.create({
      data: {
        question: 'Install shared EV charging bays in Basement Level 1?',
        createdBy: admin.id,
        options: {
          create: [
            { label: 'Yes, approve 4 charging bays', sortOrder: 0 },
            { label: 'Yes, start with 2-bay pilot', sortOrder: 1 },
            { label: 'Defer to next AGM', sortOrder: 2 },
          ],
        },
      },
      include: { options: true },
    });

    await prisma.pollVote.create({
      data: {
        pollId: poll.id,
        optionId: poll.options[0].id,
        flatId: flatB201,
        voterId: resident2.id,
      },
    });
  }

  const complaintCount = await prisma.complaint.count();
  if (complaintCount === 0) {
    await prisma.complaint.createMany({
      data: [
        {
          flatId: flatA101,
          flatNumber: 'A-101',
          residentId: resident1.id,
          residentName: resident1.fullName,
          category: 'water',
          title: 'Low pressure in kitchen line',
          description: 'Pressure drops between 7 AM and 9 AM on 1st floor Wing A.',
          status: 'open',
        },
        {
          flatId: flatB201,
          flatNumber: 'B-201',
          residentId: resident2.id,
          residentName: resident2.fullName,
          category: 'lift',
          title: 'Service lift ceiling light flickering',
          description: 'LED panel inside Wing B service lift needs replacement.',
          status: 'resolved',
          resolvedAt: new Date(),
        },
      ],
    });
  }

  console.log('Seed complete! Admin: admin@smartstay.app / admin123 | Guard: GRD-01 / PIN 4321');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
