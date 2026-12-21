// Optional, static diary entries. The release calendar determines which dates are still ahead.
(() => {
  'use strict';
  const calendar = window.sjCalendar;
  const rehearsal = false;
  const iso = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const day = ms => iso(ms).slice(0, 8);

  function diary(time, resident) {
    const topics = [
      ['estate', 'Explore La Conca', 'Take a look around the estate.'],
      ['songs', 'Tuscany soundtrack', 'Choose a song for each day from Friday to Sunday.'],
      resident ? ['room', 'Room update', 'Look for your room once it has been confirmed.'] :
        ['room', 'Getting there', 'Check your plans for getting to La Conca.'],
      ['menu', 'Food and drinks', 'Look for the menu once it has been confirmed.'],
      ['film', 'Weekend trailer', 'Look out for the premiere.'],
      ['closing', 'Last day for songs', 'Add or edit your songs by the end of today UK time.'],
      ['pass', 'Travel pass', 'Save your travel pass before leaving for Italy.']
    ];
    return topics.filter(([key]) => calendar.dates[key] > time);
  }

  function file(items, time) {
    // Short ASCII lines, local all-day events with an exclusive end. No links, alerts or identities.
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tuscany 2027//Guest dates//EN', 'CALSCALE:GREGORIAN'];
    const prefix = rehearsal ? 'Test - ' : '';
    for (const [key, title, detail] of items) {
      const ms = calendar.dates[key] - (key === 'closing' ? 1 : 0);
      lines.push('BEGIN:VEVENT', 'UID:' + (rehearsal ? 'test-' : '') + 'tuscany-2027-' + key + '@guest-calendar.invalid',
        'DTSTAMP:' + iso(time), 'DTSTART;VALUE=DATE:' + day(ms), 'DTEND;VALUE=DATE:' + day(ms + 86400000),
        'SUMMARY:' + prefix + 'Sophie & Joe - ' + title, 'DESCRIPTION:' + detail,
        'STATUS:TENTATIVE', 'TRANSP:TRANSPARENT', 'END:VEVENT');
    }
    return new Blob([...lines, 'END:VCALENDAR'].map(line => line + '\r\n'), {type:'text/calendar;charset=utf-8'});
  }

  calendar.offerDates = (list, time, resident) => {
    const dialog = list.parentElement;
    const items = diary(time, resident);
    let footer = dialog.querySelector('.srj-export');
    if (!items.length) {
      if (footer?.contains(document.activeElement)) dialog.querySelector('.srj-close').focus({preventScroll:true});
      footer?.remove();
      return;
    }
    if (!footer) {
      footer = document.createElement('footer');
      footer.className = 'srj-export';
      const button = document.createElement('button');
      button.type = 'button';
      const note = document.createElement('p');
      note.setAttribute('role','status');
      footer.append(button, note);
      dialog.append(footer);
    }
    const [button, note] = footer.children;
    button.textContent = items.length === 1 ? 'Save the last date to my calendar' :
      'Save ' + items.length + ' dates to my calendar';
    button.onclick = () => {
      try {
        const url = URL.createObjectURL(file(items, time));
        const link = document.createElement('a');
        link.href = url;
        link.download = (rehearsal ? 'Test - ' : '') + 'Tuscany - planned reveals.ics';
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        note.textContent = 'Open the downloaded file to add the dates to your calendar. Dates may change, so check back here';
      } catch {
        note.textContent = 'Couldn’t save the calendar. You can still see all the dates here';
      }
    };
  };
})();
