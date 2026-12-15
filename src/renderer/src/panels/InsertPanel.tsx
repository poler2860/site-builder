import { useState } from 'react';
import { BlocksProvider, useEditor } from '@grapesjs/react';
import type { Block } from 'grapesjs';
import { ChevronRight, Search } from 'lucide-react';
import { insertBlock } from '../ui/editorActions';

export function InsertPanel() {
  const editor = useEditor();
  const [query, setQuery] = useState('');
  const [closed, setClosed] = useState<Record<string, boolean>>({});

  return (
    <BlocksProvider>
      {({ mapCategoryBlocks, dragStart, dragStop }) => {
        const groups = filterGroups(mapCategoryBlocks, query);
        return (
          <>
            <label className="search">
              <Search size={14} />
              <input placeholder="Search sections and elements" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <div className="panel-scroll">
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
                      <div className={'block-grid' + (category === 'Elements' ? ' compact' : '')}>
                        {blocks.map((b) => (
                          <div
                            key={b.getId()}
                            className="block-tile"
                            draggable
                            role="button"
                            tabIndex={0}
                            title={`Drag onto the page, or click to add “${b.getLabel()}”`}
                            onDragStart={(e) => dragStart(b, e.nativeEvent)}
                            onDragEnd={() => dragStop(false)}
                            onClick={() => insertBlock(editor, b.getId())}
                            onKeyDown={(e) => e.key === 'Enter' && insertBlock(editor, b.getId())}
                          >
                            <div className="block-thumb" dangerouslySetInnerHTML={{ __html: String(b.getMedia() || '') }} />
                            <div className="block-label">{b.getLabel()}</div>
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

function filterGroups(map: Map<string, Block[]>, query: string): [string, Block[]][] {
  const q = query.trim().toLowerCase();
  return [...map.entries()]
    .map(([cat, blocks]) => [cat, q ? blocks.filter((b) => b.getLabel().toLowerCase().includes(q)) : blocks] as [string, Block[]])
    .filter(([, blocks]) => blocks.length > 0);
}

