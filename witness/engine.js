// A possibility is a two-digit key: one-based suspect, then method.
// Each observation describes the worlds in which the witness could have said it.
// For instance "2* 3*" keeps two suspects; "13 22" relates a person to a method.
export const LIMIT = 3;
export const key = (person, method) => String(person + 1) + (method + 1);
export function possible(file, clues = []) {
    const result = [];
    for (const [p] of file.people.entries()) {
        for (const [m] of file.methods.entries()) {
            const pair = key(p, m);
            if (clues.every(i => file.traces[i].worlds.includes(pair))) result.push(pair);
        }
    }
    return result;
}

export function investigation(file) {
    const worlds = possible(file);
    const traces = file.traces.map(([ask, say, pattern = '**']) => {
        const alternatives = pattern.split(' ');
        const fits = worlds.filter(pair => alternatives.some(a =>
            a.length === 2 && (a[0] === '*' || a[0] === pair[0]) && (a[1] === '*' || a[1] === pair[1])));
        return { ask, say, worlds: fits };
    });
    const full = { ...file, traces };
    const answers = possible(full, traces.map((_, i) => i));
    if (answers.length !== 1) throw Error(file.title + ' 缺少唯一解');
    const [answer] = answers;
    const proofs = [];
    function explore(group, start) {
        if (possible(full, group).length === 1) {
            if (!redundant(full, group)) proofs.push(group);
            return;
        }
        if (group.length < LIMIT) {
            for (let i = start; i < traces.length; i++) explore([...group, i], i + 1);
        }
    }
    explore([], 0);
    if (!proofs.length) throw Error(file.title + ' 三問內無法解出');
    return { ...full, answer, proofs };
}

function redundant(file, clues) {
    return clues.some(item => possible(file, clues.filter(other => other !== item)).length === 1);
}
export function openBook() {
    return { heard: [], cited: [], person: null, method: null, crossed: [], mistakes: 0, hinted: false };
}
export function awaken(file, book, i) {
    if (!Number.isInteger(i) || !file.traces[i] || book.heard.includes(i) || book.heard.length >= LIMIT) return false;
    book.heard.push(i);
    return true;
}
export function toggle(list, item) {
    const i = list.indexOf(item);
    if (i < 0) list.push(item);
    else list.splice(i, 1);
}
export function options(file, book) {
    return file.proofs.map(group => group.filter(i => !book.heard.includes(i)))
        .filter(rest => rest.length + book.heard.length <= LIMIT)
        .sort((a, b) => a.length - b.length);
}
export function verdict(file, book) {
    if (!Number.isInteger(book.person) || !file.people[book.person] ||
        !Number.isInteger(book.method) || !file.methods[book.method] ||
        !book.cited.length || book.heard.length > LIMIT ||
        new Set(book.cited).size !== book.cited.length ||
        book.cited.some(i => !Number.isInteger(i) || !file.traces[i] || !book.heard.includes(i))) {
        return { reason: 'missing' };
    }
    const matches = possible(file, book.cited);
    if (matches.length > 1) return { reason: 'short', count: matches.length };
    if (redundant(file, book.cited)) return { reason: 'extra' };
    if (matches[0] !== key(book.person, book.method)) return { reason: 'wrong' };
    return { stars: 1 + Number(!book.mistakes) + Number(!book.hinted) };
}
export function check(file, book) {
    const result = verdict(file, book);
    if (result.reason && result.reason !== 'missing') book.mistakes++;
    return result;
}
