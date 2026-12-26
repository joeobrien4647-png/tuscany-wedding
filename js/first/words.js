// The guest-facing words, every line chosen by Joe on 23 and 24 Nov 2026 (go-live section 5 lists what changed).
// Keep lines short and plain. Placeholders: {n}, {names}, {date}, {share}, {total} (the food step), and on the Getting
// there card {from}, {to}, {drive}, {km}, {price}. No amounts or payment dates in this file: {share} and {due} (the day
// the share is due by) are filled from js/first/core.js.
(function (root) {
  'use strict';
  const DUE = 'Send your share by {due} to secure your room';

  const words = {
    cover: {
      kicker: 'Sophie & Joe',
      for: 'For',
      forBack: 'Welcome back',
      forNobody: 'You’re invited',
      hint: 'Tap the seal',
      sealLabel: 'Open the invitation',
      foot: 'Tuscany, May 2027'
    },
    minute: {
      skip: 'Skip',
      listen: 'Play music',
      mute: 'Mute',
      pause: 'Pause invitation',
      resume: 'Resume invitation',
      soundOn: 'Sound is on',
      soundOff: 'Sound is off',
      title: 'Tuscany',
      dates: 'Friday 28 to Monday 31 May 2027',
      estateKicker: 'Join us at',
      estate: 'La Conca',
      weekendKicker: 'The plan'
    },
    ask: {
      question: 'Coming to Tuscany?',
      yes: 'Wouldn’t miss it',
      no: 'Can’t make it',
      onlyOne: 'Not all of us can make it',
      who: 'Who can make it?',
      pick: 'Choose everyone who can come',
      confirm: 'Save reply ({n})',
      check: 'We couldn’t check the latest reply. Please try again',
      changed: 'The reply has changed on another phone. Please check before saving',
      back: 'Back',
      replied: 'Your reply is in',
      change: 'Change my answer',
      saving: 'Saving your reply',
      closesNote: 'Let us know by {date}',
      watchAgain: 'Watch the invitation again'
    },
    yes: {
      title: 'Tuscany, here you come',
      line: 'You’re on the list'
    },
    no: {
      title: 'We’ll raise a glass to you',
      line: 'Changed your mind?',
      again: 'Reply again',
      until: 'Change it any time until {date}'
    },
    closed: {
      line: 'Replies have closed',
      message: 'Please message Joe or Sophie'
    },
    nolink: {
      line: 'Please use the link Joe or Sophie sent you'
    },
    home: {
      kicker: 'Ciao',
      launch: {
        weekend: 'The weekend', dates: '28–31 May 2027',
        wear: 'What to wear', pack: 'Save the packing guide',
        travel: 'Getting there', arrival: 'Arrivals and departures',
        calendar: 'Add to calendar'
      },
      countdown: 'days till Tuscany',
      countdownOne: 'day till Tuscany',
      units: { h: 'h', m: 'm', s: 's' },
      nextIn: 'opens in {n} days',
      nextDay: 'opens in 1 day',
      nextSoon: 'opens in {n}',
      remind: 'Remind me',
      remindLabel: 'Add the weekend and the envelope dates to your calendar',
      remindEvent: '{name} opens',
      allOpen: 'Everything is open',
      opens: 'Opens {date}',
      soon: 'Still in the post',
      seeInside: 'see what\'s inside',
      photosOpens: 'Opens in June',
      today: 'Today',
      sealed: 'Sealed until {date}',
      open: 'Open',
      close: 'Close',
      back: 'Back to your trip',
      questions: 'Questions',
      watch: 'Watch the invitation again',
      notYou: 'Not you?',
      // The next step line above the dock: Joe chose all five on 7 Dec 2026.
      step: { kicker: 'Your move', reply: 'Tell us if you\'re coming', stay: 'Bag your bed', food: 'Any food needs?', songs: 'Name your dance floor song' },
      // name and what (what an envelope holds, shown in its info panel): all Joe's, as are seeInside and photosOpens
      // above (kept as they were, 23 Nov 2026). The photos stay in June until their date is known.
      envelopes: {
        estate: { name: 'The estate', what: 'Check out the venue and where you\'ll be staying' },
        room: { name: 'Your room', what: 'Where you\'ll crash after the party' },
        menu: { name: 'The feast', what: 'Check out what\'s on the menu' },
        table: { name: 'Your seat', what: 'Who you\'ll be next to at dinner' },
        film: { name: 'The premiere', what: 'The weekend\'s official trailer, popcorn optional' },
        photos: { name: 'The snaps', what: 'Every photo, the good and the blurry' }
      },
      photosStamp: 'June'
    },
    dock: {
      labels: ['Reply', 'Stay', 'Travel', 'Weekend', 'Songs'],
      stay: { plain: 'Stay', choose: 'Stay?', villa: 'La Conca', own: 'Own place' },
      states: { plain: 'Ready to read', glow: 'Something to do', done: 'Done' },
      label: 'Plan your trip'
    },
    stay: {
      title: 'Where will you stay?',
      get: 'You get',
      need: 'You need to',
      recommended: 'Recommended',
      rooms: 'Tour the rooms',
      villa: {
        title: 'With us at La Conca',
        sub: 'All three nights, everything included',
        get: ['A bed stumbling distance away', 'Fed morning, noon and night', 'Open bar, all weekend', 'Wake up next to the pool'],
        need: [DUE]
      },
      own: {
        title: 'I’ll book my own place',
        sub: 'Stay nearby, we’ll feed you at all three',
        get: ['Welcome night, the wedding and Pool day & BBQ', 'Food and drinks at all three'],
        need: ['Sort your own breakfasts and other lunches', 'Nothing to pay us'],
        miss: 'Fair warning: breakfast, the pool and the late nights all happen at the villa'
      },
      confirm: { villa: 'Stay at La Conca', own: 'Book my own place' },
      share: 'We do ask for {share} to cover the cost of accommodation at the villa, but it also includes all food and drink costs for the entirety of your stay',
      due: DUE,
      word: 'Have a word with us if you need to',
      fixed: 'Locked in! Message Joe or Sophie to change it',
      saving: 'Saving your choice',
      sorted: 'All sorted'
    },
    replyCard: {
      coming: 'On the list',
      closed: 'To change your reply, please message Joe or Sophie'
    },
    // The food step in the Reply card: one screen per person coming. Each pick label fits two per row on a small phone.
    food: {
      title: 'Any food needs?',
      hint: 'Tap all that apply',
      step: '{n} of {total}',
      picks: {
        vegetarian: 'Vegetarian', vegan: 'Vegan', pescatarian: 'Pescatarian', glutenfree: 'Gluten free', dairyfree: 'Dairy free',
        nuts: 'Nut allergy', shellfish: 'Shellfish allergy', nopork: 'No pork', noalcohol: 'No alcohol', none: 'Nothing for me'
      },
      note: 'Anything else?',
      notePlaceholder: 'A short note for the kitchen',
      next: 'Next',
      back: 'Back',
      done: 'Done',
      saving: 'Saving your food needs',
      saved: 'Saved',
      line: 'Food needs given for {n} of {total}',
      lineNone: 'No food needs given yet',
      add: 'Add food needs',
      change: 'Change food needs',
      see: 'See food needs',
      leave: 'Back to your reply',
      closed: 'Locked in! Message Joe or Sophie to change them'
    },
    // The Getting there card. Airports, airlines, drive times and tolls are not here: they come from the data file.
    travel: {
      title: 'Getting there',
      mapLabel: 'A map of your trip',
      arrival: {
        in: 'Friday 28 May', when: 'Arrive in the afternoon, then join us for pizza and drinks in the evening',
        out: 'Monday 31 May', leave: 'We’ll be heading off in the morning, after breakfast for those staying at the villa',
        heading: 'Before you book',
        travel: 'Please arrange your own journey to La Conca. We’ll share the exact times before you travel',
        access: 'If you need a hand with access, message Sophie or Joe before booking',
        plan: 'Plan your journey', note: 'Saving a travel plan here doesn’t book transport',
        finding: 'Finding the villas',
        findingLead: 'A postcode can take you to the wrong part of the estate. These what3words addresses take you right to each villa',
        findingMore: 'We’ll tell you which villa to head to before you travel',
        pins: [{ name: 'Villa Vallorsaia', words: 'godfather.celebrations.loud' }, { name: 'Villa Santarsa', words: 'dignify.gales.shared' }]
      },
      back: 'Back',
      stampMark: 'Confirmed',
      view: { whole: 'Whole trip', close: 'Close up' },
      fields: { from: 'From', to: 'To', last: 'Last stretch', days: 'Days', choose: 'Choose' },
      summary: {
        empty: 'Build your trip',
        comparing: 'Comparing {n} airports',
        comparingOne: 'Flying from {from}',
        trip: '{from} to {to}',
        landing: 'Landing at {to}',
        italy: 'Already in Italy',
        road: 'Driving all the way',
        train: 'By train all the way'
      },
      from: {
        title: 'Where are you setting off from?',
        hint: 'Pick as many airports as you like',
        airports: 'UK airports',
        or: 'Or',
        each: 'Airport by airport',
        compare: 'Compare {n} routes',
        compareOne: 'See 1 route',
        groups: {
          london: 'London', northwest: 'North West', yorkshire: 'Yorkshire and North East', midlands: 'Midlands',
          scotland: 'Scotland', southwest: 'South West and Wales', ni: 'Northern Ireland'
        },
        kinds: { ABROAD: 'Outside the UK', ITALY: 'Already in Italy', ROAD: 'Driving all the way', TRAIN: 'Train all the way' }
      },
      route: {
        title: 'Pick a route',
        landing: 'Where are you landing?',
        again: 'See the routes again',
        sorts: { drive: 'Shortest drive', airport: 'By airport', price: 'Cheapest' },
        usually: 'Usually {names}',
        drive: '{drive} drive',
        check: 'Routes change, so check before you book',
        change: 'Flying with a change?',
        changeFrom: 'Leaving from',
        other: 'Landing somewhere else?',
        otherHint: 'Which airport?',
        otherDone: 'Use this airport',
        notFlying: 'Not flying',
        noDirect: 'No direct flights from here, try flying with a change'
      },
      last: {
        title: 'And the last stretch?',
        options: { hire: 'Hire car', lift: 'Getting a lift', taxi: 'Taxi', public: 'Public transport', own: 'Own car' },
        fact: '{drive}, {km} km',
        liftNote: 'Yours to arrange with whoever’s driving'
      },
      days: {
        title: 'Which days?',
        arriving: 'Arriving',
        leaving: 'Leaving',
        span: '{from} to {to}',
        stay: '{from}, staying on',
        arrive: { early: 'Earlier', thu: 'Thu 27', fri: 'Fri 28', sat: 'Sat 29' },
        leave: { sun: 'Sun 30', mon: 'Mon 31', later: 'Staying on' },
        on: {
          early: 'A longer trip', thu: 'The day before', fri: 'Welcome night', sat: 'The wedding',
          sun: 'Pool day & BBQ', mon: 'Goodbyes', later: 'A longer trip'
        }
      },
      done: {
        title: 'All set?',
        hint: 'Tap any box on the ticket to change it',
        stamp: 'Stamp my ticket',
        review: 'Check before sharing',
        warning: 'This shares your plan with Sophie and Joe. It may replace a ticket saved on another phone. Nothing is booked',
        confirm: 'Share this plan',
        needReply: 'Reply first, then stamp',
        saving: 'Stamping your ticket',
        failed: 'Could not stamp it, please try again',
        retry: 'Try again',
        change: 'What’s changed?',
        parts: { route: 'The route', last: 'The last stretch', days: 'The days' }
      },
      stamped: {
        title: 'Ticket stamped',
        hint: 'Only Joe and Sophie can see your plan',
        change: 'Change something',
        another: 'Someone travelling separately?',
        who: 'Who is this ticket for?',
        next: 'Next',
        remove: 'Remove this ticket',
        ticket: 'Ticket {n}',
        done: 'Done'
      },
      price: { from: 'from about {price}', checked: 'checked {date}', live: 'Not booked yet? See live prices' },
      load: { wait: 'Unfolding the map', failed: 'Could not load the map', retry: 'Try again' }
    },
    // The Weekend screen: four days, each with a short intro, the parts of the day and a few lines, all chosen by Joe.
    // A day's wear, bring, food and where are optional: a line that is not there is not shown.
    // The days' `about` lines, each part's `more` line, Monday's second part and `timings`: written as Sophie and Joe
    // speaking. Joe approved these words on 20 Dec 2026 ("go for all the friendliest versions"). No clock times here.
    weekend: {
      title: 'The weekend',
      vibe: 'Drinks flowing all weekend',
      timings: 'We’ll share detailed timings nearer the time',
      guide: {
        before: 'Weekend, costs & dress codes',
        after: 'What to wear & where to stay',
        place: 'La Conca, Sansepolcro',
        heading: 'What to wear',
        returnReply: 'Back to your reply',
        stay: 'Staying with us',
        cost: '{share} per person covers all three nights, food and drinks. Once you choose the villa, our bank details show with your saved stay. Please send your share by {due}',
        nearby: 'Staying nearby',
        alternative: 'Join us for pizza, the wedding and the BBQ. Food and drinks at all three are on us. Arrange your own accommodation, breakfasts and other lunches',
        breakfast: 'Breakfast at La Conca is for guests staying at the villa',
        save: 'Save the four days as a picture',
        saved: 'Your picture is ready. If it opens in a new tab, press and hold it to save',
        failed: 'We couldn’t save the picture. You can still read the four days here'
      },
      hint: 'Tap a day for the details',
      swipe: 'Swipe for the next day',
      back: 'Back to the four days',
      open: 'Open the day',
      see: 'See the picture',
      unsee: 'Back to the day',
      labels: { wear: 'Dress code', food: 'Food and drink', where: 'Where' },
      days: [
        {
          date: 'Fri 28 May', name: 'Welcome night', intro: 'Arrive, unpack, then pizza and drinks till late',
          about: ['We can’t wait to have you all in one place', 'Come and say hello, we’ll get a drink in your hand, and the pizza’s on its way'],
          parts: [
            { when: 'Afternoon', what: 'Arrive and settle in', more: 'Drop your bags, then come and find us' },
            { when: 'Evening', what: 'Pizza and drinks', more: 'Nothing formal, just all of us together till late' }
          ],
          wear: 'Italian summer: smart casual, linen and shades', food: 'Pizza, and plenty of it'
        },
        {
          date: 'Sat 29 May', name: 'The wedding', intro: 'Dressed up, outdoors and dancing till late',
          about: ['The big one, and we want you right in the middle of it', 'We get married outside in the afternoon, then it’s dinner, drinks and dancing with all of you till late'],
          parts: [
            { when: 'Afternoon', what: 'The wedding', more: 'Outside at La Conca, with all of you around us' },
            { when: 'Evening', what: 'Dinner and dancing', more: 'We’ll feed you well, then see you on the dance floor' }
          ],
          wear: 'Dress to impress, ties optional, colour encouraged',
          bring: ['Dancing shoes that cope with grass', 'A layer for after dark']
        },
        {
          date: 'Sun 30 May', name: 'Pool day & BBQ', intro: 'Recovery mode: pool, cold drinks and a BBQ',
          about: ['A slow one, and you’ve earned it', 'Join us in the pool or flat out beside it, cold drink in hand, with a big BBQ on the go'],
          parts: [{ when: 'All day', what: 'Pool day and a BBQ', more: 'Come down whenever you surface' }],
          wear: 'Swimwear, shades and flip-flops', food: 'A big BBQ'
        },
        {
          date: 'Mon 31 May', name: 'Breakfast and goodbyes', intro: 'Coffee, breakfast, then the road home',
          about: ['One last breakfast together and a proper goodbye before you head home'],
          parts: [{ when: 'Morning', what: 'One last breakfast' }, { when: 'Then', what: 'Goodbyes and safe travels home' }],
          food: 'A proper breakfast'
        }
      ]
    },
    // Each answer is a string or a short list of lines (at most three, at most 44 characters each).
    questions: {
      title: 'Questions',
      gifts: { q: 'Gifts?', a: ['No gifts expected, honestly', 'Contributions to our honeymoon', 'would be incredibly appreciated'] },
      reach: { q: 'How do I reach you?', a: ['Message Joe or Sophie directly', 'The way you normally would'] },
      food: { q: 'Food needs?', a: ['Allergies or a diet we should know about?', 'Add them in your reply, person by person'] },
      cost: {
        q: 'What does it cost?',
        a: ['At La Conca your share is {share}', 'That covers your bed, meals and drinks', 'Due by {due} to secure your room', 'Your own place: nothing to pay us']
      },
      weather: { q: 'Weather and packing?', a: ['Pack for sun by day, a layer by night', 'Forecast to follow nearer the time'] },
      bring: { q: 'Can I bring someone?', a: ['Plus-ones are very limited', 'Please ask Joe or Sophie directly'] }
    },
    songs: {
      title: 'Song requests',
      promise: "No guarantees they'll get played on the weekend",
      yours: 'Your songs',
      board: "Everyone's requests",
      search: 'Search for a song or artist',
      add: 'Add',
      metoo: 'Me too',
      mine: 'Yours',
      remove: 'Remove',
      play: 'Play a preview of {title}',
      apple: 'Apple Music',
      badge: 'Listen on Apple Music',
      count: '{n} requests',
      countOne: '1 request',
      full: "That's your three, remove one to swap",
      empty: 'Be the first to request a song',
      none: 'Nothing found',
      closed: 'Requests are closed',
      replyFirst: 'Reply first, then add songs',
      failed: 'Could not load the requests',
      searchFailed: 'Could not search right now',
      credit: 'Song previews provided courtesy of iTunes'
    },
    wait: {
      line: 'One moment'
    },
    // plan is Joe's (7 Dec 2026); the card's title is the room envelope's name.
    room: {
      plan: 'Show me where'
    },
    errors: {
      save: 'Could not save, please try again',
      load: 'Could not load, please try again',
      retry: 'Try again'
    }
  };

  root.sjFirst = Object.assign(root.sjFirst || {}, { words });
  if (typeof module !== 'undefined' && module.exports) module.exports = { words };
})(typeof window !== 'undefined' ? window : globalThis);
