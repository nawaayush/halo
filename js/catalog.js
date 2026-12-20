export const tracks = [
  {
    id: "amazing-grace",
    title: "Amazing Grace",
    artist: "John Newton, 1779; tune New Britain, 1835",
    album: "Midwinter",
    section: "Christmas and New Year",
    src: "media/a-full.mp3",
    dur: 102.1,
    palette: ["#241610", "#c46a45", "#f3d2b8"],
    lines: [
      { t: 0.75, text: "Amazing grace, how sweet the sound," },
      { t: 2.9, text: "that saved a wretch like me." },
      { t: 5.0, text: "I once was lost, but now am found," },
      { t: 7.3, text: "was blind, but now I see." },
      { t: 11.0, text: "'Twas grace that taught my heart to fear," },
      { t: 15.5, text: "and grace my fears relieved." },
      { t: 20.0, text: "How precious did that grace appear" },
      { t: 24.0, text: "the hour I first believed." },
      { t: 40.0, text: "Through many dangers, toils and snares" },
      { t: 50.0, text: "I have already come." },
      { t: 70.0, text: "'Tis grace hath brought me safe thus far," },
      { t: 88.0, text: "and grace will lead me home." }
    ]
  }
];

export const playlists = [
  {
    id: "midwinter",
    title: "Midwinter",
    kicker: "Long night",
    blurb: "Carols kept close. Real instruments, words arriving in time.",
    ids: ["amazing-grace"]
  }
];
