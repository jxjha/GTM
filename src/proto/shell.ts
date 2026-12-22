export const SHELL = `<div class="scrim" id="scrim"></div>
<div class="app">
  <aside class="side" id="side" aria-label="Reports">
    <div class="brand"><div class="mark sq">G</div><div><b>GTM Copilot</b><span>Social, ads and web analytics</span></div></div>
    <button class="newr sq" id="newR" type="button">+ New report</button>
    <div class="sl">Saved reports</div>
    <nav id="rlist"></nav>
    <div class="dsbar"><button class="newr sq" id="btnData" type="button">Data &amp; import</button><button class="newr sq" id="btnGuide" type="button">Guide</button><button class="newr sq" id="btnSet" type="button">Settings &amp; keys</button></div>
    <div class="uisize" role="group" aria-label="Interface size"><span>Size</span><button type="button" data-size="s" aria-label="Small interface">S</button><button type="button" data-size="m" aria-label="Medium interface">M</button><button type="button" data-size="l" aria-label="Large interface">L</button><button type="button" data-size="xl" aria-label="Extra large interface">XL</button></div>
    <div class="tg" role="group" aria-label="Colour theme">
      <button type="button" data-th="auto" aria-label="Match system" title="Match system"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg></button>
      <button type="button" data-th="light" aria-label="Light" title="Light"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></button>
      <button type="button" data-th="dark" aria-label="Dark" title="Dark"><svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg></button>
    </div>
    <div class="sfoot">Reports are yours to edit. Change a view, then save it.</div>
  </aside>
  <div class="rz" id="rzl" role="separator" aria-orientation="vertical" aria-label="Resize reports panel" tabindex="0" title="Drag to resize, double-click to reset"></div>
  <section class="centre sq" aria-label="Report">
    <header class="ctop">
      <button class="ib sq" id="btnSide" type="button">Reports</button>
      <nav class="tabs sq" role="tablist" aria-label="Modes">
        <button class="sq" role="tab" data-tab="ask">Ask</button>
        <button class="sq" role="tab" data-tab="content">Content</button>
        <button class="sq" role="tab" data-tab="planner">Planner</button>
        <button class="sq" role="tab" data-tab="competitors">Competitors</button>
        <button class="sq" role="tab" data-tab="leads">Leads</button>
      </nav>
      <button class="ib sq" id="btnUndo" type="button" disabled title="Nothing to undo">Undo</button>
      <button class="ib sq" id="btnRedo" type="button" disabled title="Nothing to redo">Redo</button>
      <button class="ib sq" id="btnChat" type="button">Chat</button>
    </header>
    <div class="scroll"><div class="canvas">
      <div class="sbanner sq" id="sbanner" hidden></div>
      <div class="rhead">
        <input class="rt" id="rtitle" aria-label="Report name" maxlength="60">
        <span class="rs" id="rstat"></span>
        <button class="sbtn sq" id="btnSaveAs" type="button">Save as new</button>
        <button class="sbtn pri sq" id="btnSave" type="button">Save</button>
        <div class="xm"><button class="sbtn sq" id="btnExp" type="button" aria-haspopup="true">Export ▾</button>
          <div class="pop xpop sq" id="expPop" hidden role="dialog" aria-label="Export">
            <div class="xfmt" role="radiogroup" aria-label="Format">
            <button type="button" data-x="pdf" aria-pressed="true"><b>PDF</b><small>Charts and tables, ready to send</small></button>
            <button type="button" data-x="xlsx" aria-pressed="false"><b>Excel (.xlsx)</b><small>One sheet per table, real numbers</small></button>
            <button type="button" data-x="html" aria-pressed="false"><b>Interactive report (.html)</b><small>Slide-style page: hover, arrow keys</small></button>
            <button type="button" data-x="csv" aria-pressed="false"><b>CSV</b><small>One table, the columns you pick</small></button>
            </div>
            <div class="xsel" id="xSel"></div>
            <button type="button" class="sbtn pri sq xgo" id="xGo">Download</button>
          </div></div>
      </div>
<main id="main">


<!-- ASK -->
<section id="tab-ask" hidden>

  <div class="pg" data-t="Overview">
    <div class="strip" id="strip" aria-label="Posts in scope"></div>
    <div class="fbar" id="fbar"></div>
    <div class="tiles" id="tiles"></div>
    <div class="badge-local" id="localBadge"></div>
    <p class="note" id="note" hidden></p>
    <div class="grid2">
      <div class="card sq"><h3 id="barTitle"></h3><p class="sub" id="barSub"></p><div id="mleg"></div><div id="bars"></div></div>
      <div class="card sq"><div class="chead"><div><h3 id="lineTitle"></h3><p class="sub" id="lineSub"></p></div><div class="ltools" id="ltools"></div></div><div id="refLine"></div><div class="legend" id="legend"></div><div class="chartbox" id="chart"></div><p class="ltn" id="ltNote"></p></div>
    </div>
  </div>
  <div class="pg" data-t="Charts">
    <div class="grid2">
      <div class="card sq" id="c1"></div><div class="card sq" id="c2"></div>
      <div class="card sq" id="c3"></div><div class="card sq" id="c4"></div>
    </div>
  </div>
  <div class="pg" data-t="Insights">
    <div class="grid2">
      <div class="card sq" id="c5"></div><div class="card sq" id="c6"></div>
      <div class="card sq" id="c7"></div><div class="card sq" id="c8"></div>
    </div>
  </div>
  <div class="pg" data-t="Platforms">
    <div class="card sq"><h3>Platforms side by side</h3><p class="sub">Selected metrics per platform, with the change against the previous period and a daily trend. The total row leaves out reach, which cannot be added across platforms. Click a row to highlight that platform.</p><div class="tblw"><table class="tbl cmpp" id="cmpPlat"></table></div></div>
    <div class="card sq" id="folCard" hidden><h3>Follower growth</h3><p class="sub" id="folSub"></p><div class="tblw"><table class="tbl" id="folTbl"></table></div></div>
  </div>
  <div class="pg" data-t="All posts">
    <div class="card sq"><div class="chead"><div><h3>All posts in scope</h3><p class="sub" id="postSub"></p></div><div class="tnav" id="postNav"></div></div><div class="ptools" id="ptools"></div><div class="tblw"><table class="tbl" id="postTbl"></table></div></div>
  </div>
  <div class="pg" data-t="Summary">
    <div class="grid2">
      <div class="card sq"><h3>By platform</h3><p class="sub">Same filters, one row per platform</p><div class="tblw"><table class="tbl" id="platTbl"></table></div></div>
      <div class="card sq"><h3>Takeaway</h3><p class="sub">Written from the numbers on the other pages</p><div class="take sq" id="take"></div></div>
    </div>
    <div class="card sq about"><h3>About these numbers</h3><p class="sub">Why figures can differ between platforms and views</p><div id="about"></div></div>
  </div>
</section>

<!-- CONTENT -->
<section id="tab-content" hidden>
  <div class="pg" data-t="One post, every platform">
  <h2>One post, every platform</h2>
  <p class="ask-s">The same post on Instagram, YouTube, TikTok, LinkedIn, Facebook or X is one item here, with each platform underneath. Engagements add up. Reach and impressions stay per platform, because the same person can see it twice.</p>
  <div id="reviewQ"></div>
  <div class="card sq"><div class="chead"><div><h3>Content items</h3><p class="sub" id="contentSub"></p></div></div><div id="contentList"></div></div>
  </div>
  <div class="pg" data-t="Tags">
  <h2>Tags</h2>
  <p class="ask-s">Auto-tags come from the caption: theme, format, hook, call to action and campaign hashtags. Add your own tags on any content item. This table ranks tags across all platforms together.</p>
  <div class="card sq"><h3>Tag performance</h3><p class="sub">Combined engagements and median engagement rate per content item. Rate is n/a where a file has no impressions.</p><div class="tblw"><table class="tbl" id="tagTbl"></table></div></div>
  </div>
</section>

<!-- PLANNER -->
<section id="tab-planner" hidden>

  <div class="pg" data-t="Themes and ideas">
  <h2>Plan what to publish next</h2>
  <p class="ask-s">Themes are scored from what actually performed. Drafts get a predicted engagement range, never a single made-up number.</p>
  <div class="pl-grid">
    <div class="card sq">
      <h3>Your best themes</h3><p class="sub" id="thSub">Organic engagement rate, last 2 weeks</p>
      <div id="themes"></div>
    </div>
    <div class="card sq">
      <h3>New idea</h3><p class="sub">Pick a theme and a platform to see the expected range</p>
      <form class="idea" id="ideaForm">
        <div class="full"><label for="iTitle">Working title</label><input id="iTitle" value="Five GTM metrics worth tracking weekly"></div>
        <div><label for="iTheme">Theme</label><select id="iTheme"></select></div>
        <div><label for="iPlat">Platform</label><select id="iPlat"></select></div>
        <div><label for="iDate">Publish date</label><input id="iDate" type="date" value="2026-12-22"></div>
        <div class="full"><label for="iNote">Notes</label><textarea id="iNote" rows="2" placeholder="Angle, hook, assets, who reviews it"></textarea></div>
        <div style="align-self:end"><button class="btn sq" type="submit">Add to plan</button></div>
      </form>
      <div class="pred sq" id="pred"></div>
    </div>
  </div>
  </div>
  <div class="pg" data-t="Calendar">
  <div class="card sq">
    <h3>Content calendar</h3><p class="sub">Upcoming posts and articles. Add ideas on the previous page.</p>
    <div id="plans"></div>
  </div>
  </div>
</section>

<!-- COMPETITORS -->
<section id="tab-competitors" hidden>

  <div class="pg" data-t="Compare">
  <h2>How you compare</h2>
  <p class="ask-s">Public competitor posts, grouped by theme. Figures are estimates from public data and are labelled as such.</p>
  <div class="grid2">
    <div class="card sq">
      <h3>Engagement rate by theme</h3><p class="sub">Your organic posts vs competitor average (estimated)</p>
      <div class="cl"><span><i style="background:var(--accent)"></i>You</span><span><i style="background:var(--muted)"></i>Competitors</span></div>
      <div id="cmpBars"></div>
    </div>
    <div class="card sq"><h3>What to do about it</h3><p class="sub">Gaps worth acting on</p><div class="ins" id="cmpIns"></div></div>
  </div>
  </div>
  <div class="pg" data-t="Side by side">
  <div class="card sq"><h3>You against each competitor</h3><p class="sub">Posting frequency, estimated rate and what each account posts most. Competitor figures are estimates from public data.</p><div class="tblw"><table class="tbl" id="cmpSide"></table></div></div>
  </div>
  <div class="pg" data-t="Competitor posts">
  <div class="card sq"><div class="chead"><div><h3>Competitor posts</h3><p class="sub">Estimated from public data, last 2 weeks</p></div><div class="tnav" id="cmpNav"></div></div><div class="tblw"><table class="tbl" id="cmpTbl"></table></div></div>
  </div>
</section>

<!-- LEADS -->
<section id="tab-leads" hidden>

  <div class="pg" data-t="Pipeline">
  <h2>Leads from your content</h2>
  <p class="ask-s">Every lead is tied to the post or article that created it. Move cards between stages.</p>
  <div class="board" id="board"></div>
  </div>
  <div class="pg" data-t="Sources">
  <div class="card sq"><h3>Which content produces leads</h3><p class="sub">Ranked by number of leads</p><div id="srcs"></div></div>
  </div>
</section>

</main>



    </div></div>
    <footer class="pager" id="pager" aria-label="Pages"></footer>
    <div id="toast" role="status"></div>
  </section>
  <div class="rz" id="rzr" role="separator" aria-orientation="vertical" aria-label="Resize chat panel" tabindex="0" title="Drag to resize, double-click to reset"></div>
  <div class="zoomv" id="zoomv" hidden><div class="zin sq" role="dialog" aria-modal="true" aria-label="Enlarged chart"><button type="button" class="zx" id="zx" aria-label="Close">×</button><div id="zbody"></div></div></div>
  <aside class="chat sq" id="chat" aria-label="Chat">
    <div class="ch-head"><div><b>Chat</b><span>Ask about your data. Follow-ups keep context, for example "only LinkedIn" or "and last month?".</span></div><button class="ib sq" id="btnClearChat" type="button">Clear</button></div>
    <p class="ch-demo" role="note">Demo build on dummy sample data. Do not enter real credentials. No key is needed: questions are read on this device. An optional API key in Settings only sends your question text to your chosen provider.</p>
    <div class="thread" id="thread" aria-live="polite"></div>
    <div class="ch-foot">
      <div class="sl2" id="suggLabel">Try asking</div>
      <div class="chips" id="sugg"></div>
      <form class="composer sq" id="askForm"><input id="q" type="text" autocomplete="off" placeholder="Ask about your marketing data" aria-label="Ask a question"><button class="send sq" type="submit" aria-label="Send">&#8593;</button></form>
    </div>
  </aside>
</div>
`;
