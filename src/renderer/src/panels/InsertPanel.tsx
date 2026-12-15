import { useState } from 'react';
import { BlocksProvider, useEditor } from '@grapesjs/react';
import type { Block } from 'grapesjs';
import { ChevronRight, Search, X } from 'lucide-react';
import { ELEMENTS } from '../library/blocks';
import { LivePreview } from '../library/LivePreview';
import { MY_SECTIONS, removeSaved, useSaved } from '../library/saved';
import { useApp, type InsertTab } from '../store/app';
import { Segmented } from '../ui/controls';
import { useTheme } from '../theme/state';
import { insertBlock } from '../ui/editorActions';

export function InsertPanel() {
  const editor = useEditor();
  const theme = useTheme((s) => s.theme);
  useSaved((s) => s.items); // the list changed
  const tab = useApp((s) => s.insertTab);
  const setTab = useApp((s) => s.setInsertTab);
  const [query, setQuery] = useState('');
  const [closed, setClosed] = useState<Record<string, boolean>>({});

  return (
    <BlocksProvider>
      {({ mapCategoryBlocks, dragStart, dragStop }) => {
        const groups = filterGroups(mapCategoryBlocks, query, tab);
        return (
          <>
            <label className="search">
              <Search size={14} />
              <input placeholder="Search sections and elements" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            {!query && (
              <div className="insert-tabs">
                <Segmented<InsertTab> label="What to add" value={tab} onChange={setTab}
                  options={[{ value: 'sections', label: 'Sections' }, { value: 'elements', label: 'Elements' }]} />
              </div>
            )}
            <div className="panel-scroll" key={tab}>
              {groups.length === 0 && <div className="empty">No matches for “{query}”.</div>}
              {groups.map(([category, blocks]) => {
                const isClosed = !query && closed[category];
                return (
                  <div className="block-group" key={category}>
                    <button className="block-group-title" onClick={() => setClosed((c) => ({ ...c, [category]: !c[category] }))}>
                      <ChevronRight size={13} style={{ transform: isClosed ? 'none' : 'rotate(90deg)', transition: 'transform .12s' }} />
                      {category}
                    </button>
                    {!isClosed && (
                      <div className={'block-grid' + (category === ELEMENTS ? ' compact' : ' wide')}>
                        {blocks.map((b) => (
                          <div
                            key={b.getId()}
                            className="block-tile"
                            draggable
                            role="button"
                            tabIndex={0}
                            aria-label={b.getLabel()}
                            title={`Drag onto the page, or click to add “${b.getLabel()}”`}
                            onDragStart={(e) => dragStart(b, e.nativeEvent)}
                            onDragEnd={() => dragStop(false)}
                            onClick={() => insertBlock(editor, b.getId())}
                            onKeyDown={(e) => e.key === 'Enter' && insertBlock(editor, b.getId())}
                          >
                            {b.getMedia()
                              ? <div className="block-thumb" dangerouslySetInnerHTML={{ __html: String(b.getMedia()) }} />
                              : <div className="block-thumb live"><LivePreview html={String(b.getContent())} theme={theme} maxHeight={150} /></div>}
                            <div className="block-label">{b.getLabel()}</div>
                            {category === MY_SECTIONS && (
                              <button
                                type="button"
                                className="icon-btn sm block-remove"
                                aria-label={`Remove “${b.getLabel()}” from My sections`}
                                title="Remove from My sections"
                                onKeyDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeSaved(String(b.getId()));
                                  useApp.getState().showToast('Removed from My sections. Undo brings it back.');
                                }}
                              ><X size={13} /></button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        );
      }}
    </BlocksProvider>
  );
}

/** The chosen kind of blocks; a search looks through all of them. */
function filterGroups(map: Map<string, Block[]>, query: string, tab: InsertTab): [string, Block[]][] {
  const q = query.trim().toLowerCase();
  return [...map.entries()]
    .map(([cat, blocks]) => [cat, q ? blocks.filter((b) => b.getLabel().toLowerCase().includes(q)) : blocks] as [string, Block[]])
    .filter(([cat, blocks]) => blocks.length > 0 && (q || (cat === ELEMENTS) === (tab === 'elements')))
    .sort(([a], [b]) => Number(b === MY_SECTIONS) - Number(a === MY_SECTIONS));
}

