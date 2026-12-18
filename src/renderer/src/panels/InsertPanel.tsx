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
import { insertBlock, target } from '../ui/editorActions';
import { Component as ComponentIcon } from 'lucide-react';
import { componentsOf, copiesOf, placeCopy } from '../editor/components';
import { describe } from '../editor/names';
import { useEditorEvents } from '../editor/hooks';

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
                  options={[{ value: 'sections', label: 'Sections' }, { value: 'elements', label: 'Elements' }, { value: 'components', label: 'Components' }]} />
              </div>
            )}
            {tab === 'components' && !query ? <ComponentList /> : (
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
            )}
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


/** The site's components: click one to place a linked copy, as an element is placed. */
function ComponentList() {
  const editor = useEditorEvents('component:add component:remove component:update:name symbol');
  const theme = useTheme((s) => s.theme);
  const mains = componentsOf(editor);
  if (!mains.length) {
    return (
      <div className="empty">
        <ComponentIcon size={28} />
        <strong>No components yet</strong>
        Select an element, then choose Make a component in the Design panel. Its copies stay alike.
      </div>
    );
  }
  const place = (main: (typeof mains)[number]) => placeCopy(editor, main, target(editor, true));
  return (
    <div className="panel-scroll">
      <div className="block-group">
      <div className="block-grid wide">
        {mains.map((main) => {
          const n = copiesOf(editor, main);
          const name = describe(main).name;
          return (
            <div key={main.cid} className="block-tile" role="button" tabIndex={0} aria-label={name}
              title={`Click to add a copy of “${name}”`}
              onClick={() => place(main)} onKeyDown={(e) => e.key === 'Enter' && place(main)}>
              <div className="block-thumb live"><LivePreview html={`${main.toHTML()}<style>${editor.getCss({ component: main }) ?? ''}</style>`} theme={theme} maxHeight={150} /></div>
              <div className="block-label">{name} <span className="block-sub">{n === 1 ? '1 copy' : `${n} copies`}</span></div>
            </div>
          );
        })}
      </div>
      </div>
    </div>
  );
}
