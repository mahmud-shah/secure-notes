const mongoose = require("mongoose");

const firstNames = [
  "Nusrat",
  "Tanvir",
  "Farhana",
  "Rakib",
  "Sadia",
  "Imran",
  "Mehjabin",
  "Arif",
  "Tasnim",
  "Shafiq",
  "Priya",
  "Daniel",
  "Aisha",
  "Marco",
  "Lena",
  "Kenji",
  "Sofia",
  "Omar",
  "Hannah",
  "Mateo",
  "Chloe",
  "Yusuf",
  "Ingrid",
  "Ravi",
  "Amara",
  "Tomasz",
  "Leila",
  "Ethan",
  "Mei",
  "Jonas",
  "Zara",
  "Samuel",
  "Anika",
  "Diego",
  "Fatima",
  "Lucas",
  "Noor",
  "Elif",
  "Kwame",
];

const lastNames = [
  "Rahman",
  "Hossain",
  "Chowdhury",
  "Akter",
  "Islam",
  "Ahmed",
  "Sarkar",
  "Talukder",
  "Khan",
  "Das",
  "Mehta",
  "Okafor",
  "Rossi",
  "Fischer",
  "Tanaka",
  "Garcia",
  "Haddad",
  "Novak",
  "Lindqvist",
  "Iyer",
  "Mensah",
  "Kowalski",
  "Yilmaz",
  "Brennan",
  "Lin",
  "Moreau",
  "Silva",
];

const interestPool = [
  "chess",
  "reading",
  "football",
  "cricket",
  "photography",
  "cooking",
  "hiking",
  "cycling",
  "gardening",
  "travel",
  "music",
  "guitar",
  "painting",
  "running",
  "swimming",
  "gaming",
  "birdwatching",
  "astronomy",
  "baking",
  "poetry",
  "film",
  "calligraphy",
  "yoga",
  "chemistry",
  "robotics",
  "history",
  "languages",
  "board games",
  "fishing",
  "volunteering",
];

const noteTitles = [
  "Groceries for the week",
  "Call the landlord about the leak",
  "Ideas for the team offsite",
  "Books to borrow from the library",
  "Dentist on Thursday",
  "Questions for the API review",
  "Gift ideas for Ammu",
  "Notes from the database lecture",
  "Bike service checklist",
  "Things to pack for Cox’s Bazar",
  "Draft reply to the client",
  "Recipe: chicken rezala",
  "Monthly budget check",
  "Thesis meeting follow-ups",
  "Movies people recommended",
  "Fix the flaky login test",
  "Plants that need repotting",
  "Renew passport before March",
];

const noteBodies = [
  "Rice, lentils, onions, green chillies, eggs and a bottle of mustard oil.",
  "He said the plumber can come on Saturday morning. Ask about the bathroom tap too.",
  "Maybe a half day of planning and an afternoon walk. Check the budget with finance first.",
  "Index on owner and _id covers the list query. Ask whether we need a text index at all.",
  "Front brake pads are worn, chain needs oil, rear tyre has a slow puncture.",
  "Started at 9, finished the outline by lunch. Methods section still needs references.",
  "Two cups of yoghurt, cashew paste, a pinch of nutmeg. Do not let it boil after adding milk.",
  "Rent, utilities and internet are fixed. Eating out went over again this month.",
  "Ask Rafi for the slides from week 6. The aggregation examples were the useful part.",
  "Spider plant and the pothos by the window. Buy a bag of potting mix on the way home.",
];

const postTitles = [
  "What I learned running my first half marathon",
  "A simple way to plan your week",
  "Why I stopped using five note apps",
  "Notes on MongoDB compound indexes",
  "Cooking for one without wasting food",
  "A weekend in Srimangal tea gardens",
  "How our study group works",
  "Small habits that made my mornings easier",
  "Reading list for the monsoon",
  "Lessons from fixing a slow query",
];

const postBodies = [
  "The hardest part was not the distance, it was pacing the first five kilometres.",
  "I write three things for each day on Sunday evening and leave the rest flexible.",
  "Everything ended up scattered. One place with search turned out to be enough.",
  "Field order matters: equality first, then sort, then range. It changed our plans a lot.",
  "Cook a base once, then change the spices through the week so it doesn’t get boring.",
  "Take the early train, rent a bicycle and leave the afternoon for the lake.",
  "We meet twice a week, each person explains one topic, and nobody brings slides.",
  "Water first, phone later. It sounds obvious but it took me months to stick to it.",
];

// Small seeded generator so every run produces the same data.
function createRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function buildSampleData({
  users = 3000,
  notes = 8000,
  posts = 5000,
  seed = 42,
} = {}) {
  const random = createRandom(seed);
  const pick = (list) => list[Math.floor(random() * list.length)];

  const userDocs = Array.from({ length: users }, (_, i) => {
    const first = pick(firstNames);
    const last = pick(lastNames);
    const interests = new Set(
      Array.from({ length: 1 + Math.floor(random() * 5) }, () =>
        pick(interestPool),
      ),
    );
    return {
      _id: new mongoose.Types.ObjectId(),
      name: `${first} ${last}`,
      email: `${first}.${last}.${i}@example.com`.toLowerCase(),
      passwordHash: "not-a-real-hash",
      role: i === 0 ? "admin" : "user",
      interests: [...interests],
    };
  });

  // The first regular user writes far more than everyone else, which makes the
  // difference between an index scan and a collection scan easy to see.
  const busyUser = userDocs[1];
  const ownerFor = (i) => (i % 10 === 0 ? busyUser : pick(userDocs))._id;

  const noteDocs = Array.from({ length: notes }, (_, i) => ({
    owner: ownerFor(i),
    title: pick(noteTitles),
    content: pick(noteBodies),
  }));

  const postDocs = Array.from({ length: posts }, (_, i) => ({
    author: ownerFor(i),
    title: pick(postTitles),
    body: pick(postBodies),
  }));

  return { users: userDocs, notes: noteDocs, posts: postDocs, busyUser };
}

module.exports = { buildSampleData };
