import React from 'react';

const renderInline = (text, keyPrefix) => {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((tok, i) => {
    const key = `${keyPrefix}-${i}`;
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return <strong key={key}>{tok.slice(2, -2)}</strong>;
    }
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return <code key={key}>{tok.slice(1, -1)}</code>;
    }
    if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
      return <em key={key}>{tok.slice(1, -1)}</em>;
    }
    return <React.Fragment key={key}>{tok}</React.Fragment>;
  });
};

const MarkdownMessage = ({ content }) => {
  if (!content) return null;

  const lines = content.split('\n');
  const blocks = [];
  let listType = null;
  let listItems = [];
  let codeLines = [];
  let inCode = false;

  const flushList = (keyIdx) => {
    if (listItems.length === 0) return;
    const Tag = listType === 'ol' ? 'ol' : 'ul';
    blocks.push(
      <Tag key={`list-${keyIdx}`}>
        {listItems.map((item, i) => (
          <li key={i}>{renderInline(item, `li-${keyIdx}-${i}`)}</li>
        ))}
      </Tag>
    );
    listItems = [];
    listType = null;
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trimEnd();

    if (line.trim().startsWith('```')) {
      flushList(idx);
      if (inCode) {
        blocks.push(
          <pre key={`code-${idx}`}>
            <code>{codeLines.join('\n')}</code>
          </pre>
        );
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      return;
    }

    if (inCode) {
      codeLines.push(rawLine);
      return;
    }

    if (!line.trim()) {
      flushList(idx);
      return;
    }

    const headingMatch = line.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      flushList(idx);
      const level = headingMatch[1].length;
      const Tag = level <= 2 ? 'h3' : 'h4';
      blocks.push(<Tag key={`h-${idx}`}>{renderInline(headingMatch[2], `ht-${idx}`)}</Tag>);
      return;
    }

    const ulMatch = line.match(/^\s*[-*•]\s+(.*)$/);
    if (ulMatch) {
      if (listType && listType !== 'ul') flushList(idx);
      listType = 'ul';
      listItems.push(ulMatch[1]);
      return;
    }

    const olMatch = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (olMatch) {
      if (listType && listType !== 'ol') flushList(idx);
      listType = 'ol';
      listItems.push(olMatch[1]);
      return;
    }

    flushList(idx);
    blocks.push(<p key={`p-${idx}`}>{renderInline(line, `pt-${idx}`)}</p>);
  });

  flushList(lines.length);
  if (inCode && codeLines.length > 0) {
    blocks.push(
      <pre key="code-end">
        <code>{codeLines.join('\n')}</code>
      </pre>
    );
  }

  return <div className="markdown-content">{blocks}</div>;
};

export default MarkdownMessage;
