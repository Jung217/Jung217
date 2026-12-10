'use client';

import { useState, useRef, useEffect, useMemo } from 'react';

const CATEGORIES = [
    { key: 'experience', label: '經歷', color: '#eab308' },
    { key: 'awards', label: '獎項', color: '#f97316' },
    { key: 'journals', label: '期刊論文', color: '#ec4899' },
    { key: 'publications', label: '研討會論文', color: '#8b5cf6' },
    { key: 'milestones', label: '大事記', color: '#22d3ee' },
];

// 說明文字支援 **粗體** 與 [文字](https://網址)
const RICH_TEXT_PATTERN = /\*\*(.+?)\*\*|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;

function renderRichText(text) {
    const parts = [];
    let cursor = 0;
    for (const match of text.matchAll(RICH_TEXT_PATTERN)) {
        if (match.index > cursor) parts.push(text.slice(cursor, match.index));
        const [, bold, linkText, href] = match;
        parts.push(bold !== undefined
            ? <strong key={match.index}>{bold}</strong>
            : <a key={match.index} className="tl-link" href={href} target="_blank" rel="noopener noreferrer">{linkText}</a>);
        cursor = match.index + match[0].length;
    }
    if (cursor < text.length) parts.push(text.slice(cursor));
    return parts;
}

const MONTHS_PER_YEAR = 12;
const YEAR_DIGITS = 4;
const DIGIT_LINE_HEIGHT = 0.75;
const YEAR_SPAN_PX = 144;
const YEAR_MARKER_PX = 48;
const ROW_PX = 24;
const TREE_PADDING = 24;
const NODE_DOT_SIZE = 9;
const NODE_DOT_RADIUS = NODE_DOT_SIZE / 2;
const DOT_GAP_REM = 0.8;
const CONNECTOR_LENGTHS = [3.0, 5.8, 4.2, 6.5, 2.8, 5.1, 3.6, 6.0, 4.8, 2.5, 5.5, 3.3, 6.8, 4.0, 5.3, 2.6, 4.5, 7.0];

function findCategory(key) {
    return CATEGORIES.find((c) => c.key === key);
}

function formatDate(dateStr) {
    if (dateStr === 'present') return 'pres.';
    const [year, month] = dateStr.split('-');
    return `${year}.${month}`;
}

function getAllEntries(sections) {
    return CATEGORIES
        .flatMap((cat) => (sections[cat.key] || []).map((item) => ({ ...item, category: cat.key })))
        .sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * 每年一個區段：項目在上、橫向年份標記在下（時間由下往上，標記即該年的起點），
 * 項目區至少 YEAR_SPAN_PX 高，依月份落點，
 * 太密時以固定 ROW_PX 往下排並撐高該年區段，避免溢出到下一年。
 */
function layoutTree(entries) {
    const years = entries.map((e) => Number(e.date.slice(0, 4)));
    const maxYear = Math.max(...years, new Date().getFullYear());
    const minYear = Math.min(...years);

    const bands = [];
    const nodes = [];
    let cursor = TREE_PADDING;

    for (let year = maxYear; year >= minYear; year--) {
        const spanTop = cursor;
        let lastTop = spanTop - ROW_PX / 2;

        for (const entry of entries.filter((e) => e.date.startsWith(`${year}-`))) {
            const month = Number(entry.date.slice(5, 7));
            const monthTop = spanTop + ROW_PX / 2 + ((MONTHS_PER_YEAR - month) / MONTHS_PER_YEAR) * (YEAR_SPAN_PX - ROW_PX);
            const top = Math.max(monthTop, lastTop + ROW_PX);
            const idx = nodes.length;
            const connectorRem = CONNECTOR_LENGTHS[idx % CONNECTOR_LENGTHS.length];
            nodes.push({
                ...entry,
                top,
                side: idx % 2 === 0 ? 'tl-left' : 'tl-right',
                connectorRem,
                paddingRem: connectorRem + DOT_GAP_REM,
            });
            lastTop = top;
        }

        const spanHeight = Math.max(YEAR_SPAN_PX, lastTop + ROW_PX / 2 - spanTop);
        bands.push({ year, top: spanTop + spanHeight });
        cursor = spanTop + spanHeight + YEAR_MARKER_PX;
    }

    return { bands, nodes, height: cursor + TREE_PADDING };
}

function DateDisplay({ entry }) {
    if (entry.endDate) {
        return (
            <span className="tl-date">
                {formatDate(entry.date)} ~ {formatDate(entry.endDate)}
            </span>
        );
    }
    return <span className="tl-date">{formatDate(entry.date)}</span>;
}

function YearDigits({ year }) {
    return String(year).split('').map((digit, i) => (
        <span key={i}>{digit}</span>
    ));
}

function YearMarker({ band }) {
    return (
        <div className="tl-year-marker" style={{ top: `${band.top + YEAR_MARKER_PX / 2}px` }}>
            <span className="tl-year-pill">{band.year}</span>
        </div>
    );
}

function TimelineNode({ entry }) {
    const meta = findCategory(entry.category);
    const isLeft = entry.side === 'tl-left';
    const nodeStyle = {
        top: `${entry.top}px`,
        [isLeft ? 'paddingRight' : 'paddingLeft']: `${entry.paddingRem}rem`,
    };
    const dotStyle = {
        backgroundColor: meta.color,
        [isLeft ? 'right' : 'left']: `calc(${entry.connectorRem}rem - ${NODE_DOT_RADIUS}px)`,
    };
    return (
        <div className={`tl-node ${entry.side}`} style={nodeStyle}>
            <span className="tl-node-dot" style={dotStyle} />
            <div className="tl-connector" style={{ width: `${entry.connectorRem}rem` }} />
            <div className="tl-branch">
                <div className="tl-details tl-details--above">
                    <DateDisplay entry={entry} />
                </div>
                <span className="tl-title">{entry.title}</span>
                {entry.desc && (
                    <div className="tl-details tl-details--below">
                        <span className="tl-desc">{renderRichText(entry.desc)}</span>
                    </div>
                )}
            </div>
        </div>
    );
}

function TimelineTree({ entries }) {
    if (entries.length === 0) {
        return <p className="text-secondary">No timeline entries yet.</p>;
    }

    const { bands, nodes, height } = layoutTree(entries);

    return (
        <div className="tl-tree" style={{ height: `${height}px` }}>
            <div className="tl-trunk" style={{ top: `${TREE_PADDING}px`, bottom: `${TREE_PADDING}px` }} />

            {bands.map((band) => (
                <YearMarker key={band.year} band={band} />
            ))}

            {nodes.map((entry, idx) => (
                <TimelineNode key={idx} entry={entry} />
            ))}
        </div>
    );
}

function groupByYear(entries) {
    const groups = {};
    for (const entry of entries) {
        const year = entry.date.split('-')[0];
        if (!groups[year]) groups[year] = [];
        groups[year].push(entry);
    }
    return Object.keys(groups)
        .sort((a, b) => b.localeCompare(a))
        .map((year) => ({ year, items: groups[year] }));
}

function TimelineGrid({ entries }) {
    const currentYearRef = useRef(null);
    const [currentYearFontSize, setCurrentYearFontSize] = useState(0);
    const currentYear = String(new Date().getFullYear());

    const years = groupByYear(entries);

    useEffect(() => {
        const el = currentYearRef.current;
        if (!el) return;
        const observer = new ResizeObserver(([entry]) => {
            const h = entry.contentRect.height;
            if (h > 0) {
                setCurrentYearFontSize(h / (YEAR_DIGITS * DIGIT_LINE_HEIGHT));
            }
        });
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    if (entries.length === 0) {
        return <p className="text-secondary">No timeline entries yet.</p>;
    }

    return (
        <div className="tl-mobile-grid">
            {years.map(({ year, items }) => {
                const isCurrent = year === currentYear;
                return (
                    <div key={year} className="tl-mobile-year">
                        {isCurrent ? (
                            <span
                                className="tl-mobile-year-label tl-mobile-year-label--vertical"
                                style={currentYearFontSize ? { fontSize: `${currentYearFontSize}px`, lineHeight: DIGIT_LINE_HEIGHT } : {}}
                            >
                                <YearDigits year={year} />
                            </span>
                        ) : (
                            <span className="tl-mobile-year-label">{year}</span>
                        )}
                        <div className="tl-mobile-entries" ref={isCurrent ? currentYearRef : undefined}>
                            {items.map((entry, idx) => {
                                const meta = findCategory(entry.category);
                                return (
                                    <div key={idx} className="tl-mobile-entry">
                                        <span className="tl-mobile-dot" style={{ backgroundColor: meta.color }} />
                                        <div className="tl-mobile-content">
                                            <DateDisplay entry={entry} />
                                            <span className="tl-title">{entry.title}</span>
                                            {entry.desc && <span className="tl-desc tl-desc--visible">{renderRichText(entry.desc)}</span>}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

function CategoryList({ entries, color }) {
    if (entries.length === 0) {
        return <p className="text-secondary">No entries yet.</p>;
    }

    return (
        <ul className="tl-cat-list">
            {entries.map((entry, idx) => (
                <li key={idx} className="tl-cat-item">
                    <span className="tl-cat-dot" style={{ backgroundColor: color }} />
                    <span className="tl-cat-date">
                        {formatDate(entry.date)}
                        {entry.endDate && ` ~ ${formatDate(entry.endDate)}`}
                    </span>
                    <span className="tl-cat-title">{entry.title}</span>
                    {entry.desc && <span className="tl-cat-desc">{renderRichText(entry.desc)}</span>}
                </li>
            ))}
        </ul>
    );
}

export default function TimelineView({ sections }) {
    const allEntries = useMemo(() => getAllEntries(sections), [sections]);
    const [activeTab, setActiveTab] = useState(CATEGORIES[0].key);

    const activeMeta = findCategory(activeTab);
    const activeEntries = (sections[activeTab] || []).sort((a, b) => b.date.localeCompare(a.date));

    return (
        <>
            <section className="tl-section">
                <div className="tl-legend">
                    {CATEGORIES.map((cat) => (
                        <span key={cat.key} className="tl-legend-item">
                            <span className="tl-legend-dot" style={{ backgroundColor: cat.color }} />
                            {cat.label}
                        </span>
                    ))}
                </div>
                <TimelineTree entries={allEntries} />
                <TimelineGrid entries={allEntries} />
            </section>

            <section className="tl-tabs-section">
                <div className="tl-tabs">
                    {CATEGORIES.map((cat) => (
                        <button
                            key={cat.key}
                            className={`tl-tab${activeTab === cat.key ? ' tl-tab--active' : ''}`}
                            style={activeTab === cat.key ? { color: cat.color, borderColor: cat.color } : {}}
                            onClick={() => setActiveTab(cat.key)}
                        >
                            {cat.label}
                        </button>
                    ))}
                </div>

                <CategoryList entries={activeEntries} color={activeMeta.color} />
            </section>
        </>
    );
}
