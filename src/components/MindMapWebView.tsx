import React, { useRef, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { MindMap, MindMapNode, MindMapEdge } from '../types';

interface MindMapHTMLTranslations {
  lock: string;
  addNode: string;
  connection: string;
  addNote: string;
  zoomOut: string;
  zoomIn: string;
  center: string;
}

const getMindMapHTML = (t: MindMapHTMLTranslations) => `
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>Beyin Haritası</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    
    html, body {
      width: 100%; height: 100%;
      overflow: hidden;
      background: #0C1120;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      touch-action: none;
      -webkit-user-select: none;
      user-select: none;
    }
    
    #world {
      position: absolute;
      width: 100%; height: 100%;
      transform-origin: 0 0;
    }
    
    #edges-layer {
      position: absolute;
      width: 6000px; height: 6000px;
      left: -3000px; top: -3000px;
      pointer-events: none;
    }
    
    #nodes-layer {
      position: absolute;
      width: 6000px; height: 6000px;
      left: -3000px; top: -3000px;
    }
    
    .node {
      position: absolute;
      padding: 14px 22px;
      border-radius: 14px;
      font-size: 14px;
      font-weight: 500;
      text-align: center;
      cursor: grab;
      user-select: none;
      max-width: 200px;
      word-wrap: break-word;
      z-index: 10;
      transition: box-shadow 0.2s, transform 0.1s;
      -webkit-tap-highlight-color: transparent;
    }
    
    .node:active { cursor: grabbing; }
    
    .node.selected {
      box-shadow: 0 0 0 4px #818cf8, 0 0 30px rgba(129, 140, 248, 0.5);
      z-index: 100;
    }
    
    .node.dragging {
      opacity: 0.9;
      transform: translate(-50%, -50%) scale(1.08);
      z-index: 200;
      cursor: grabbing;
    }
    
    .node-root {
      background: linear-gradient(135deg, #5B7A9E, #7A9AB8);
      color: #fff;
      font-size: 18px;
      font-weight: 700;
      padding: 20px 32px;
      border-radius: 20px;
      max-width: 260px;
      box-shadow: 0 8px 40px rgba(91, 122, 158, 0.4);
    }
    
    .node-main {
      background: linear-gradient(135deg, #1E293B, #334155);
      color: #fff;
      border: 2px solid #5B7A9E;
      font-weight: 600;
      box-shadow: 0 4px 20px rgba(0,0,0,0.3);
    }
    
    .node-sub {
      background: #1E293B;
      color: #94A3B8;
      border: 1px solid #334155;
    }
    
    .node-detail {
      background: #111827;
      color: #64748B;
      border: 1px dashed #475569;
      font-size: 13px;
      padding: 10px 16px;
    }
    
    .node-note {
      background: linear-gradient(135deg, #F59E0B, #EAB308);
      color: #fff;
      font-size: 13px;
      padding: 12px 16px;
      border-radius: 10px;
      font-style: italic;
      max-width: 220px;
      box-shadow: 0 4px 20px rgba(245, 158, 11, 0.4);
    }
    
    .node-badge {
      position: absolute;
      top: -8px;
      right: -8px;
      width: 20px; height: 20px;
      background: #F59E0B;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      border: 2px solid #0C1120;
      color: #fff;
    }
    .node-badge svg { width: 12px; height: 12px; flex-shrink: 0; fill: currentColor; }
    
    .edge {
      stroke: #404060;
      stroke-width: 2;
      fill: none;
    }
    
    .edge-main { stroke: #5B7A9E; stroke-width: 3; }
    .edge-sub { stroke: #475569; stroke-width: 2; }
    .edge-detail { stroke: #334155; stroke-width: 1.5; stroke-dasharray: 6 4; }
    .edge-custom { stroke: #38BDF8; stroke-width: 2.5; }
    .edge-temp { stroke: #F59E0B; stroke-width: 2; stroke-dasharray: 8 4; opacity: 0.8; }
    
    .arrow-marker { fill: #38BDF8; }
    
    /* Toolbar */
    #toolbar {
      position: fixed;
      bottom: 24px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      gap: 4px;
      background: rgba(17, 24, 39, 0.95);
      padding: 10px 16px;
      border-radius: 28px;
      border: 1px solid #334155;
      box-shadow: 0 8px 32px rgba(0,0,0,0.5);
      z-index: 1000;
      width: 80%;
    }
    
    .tb-btn {
      width: 48px; height: 48px;
      border-radius: 24px;
      border: none;
      background: #1E293B;
      color: #fff;
      font-size: 20px;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: all 0.2s;
    }
    
    .tb-btn:hover { background: #334155; transform: scale(1.05); }
    .tb-btn.active { background: #5B7A9E; }
    .tb-btn.locked { background: #f59e0b; }
    .tb-btn svg { width: 24px; height: 24px; fill: currentColor; }
    
    .tb-divider {
      width: 1px;
      background: #334155;
      margin: 8px 4px;
    }
    
    /* Mode Banner */
    #mode-banner {
      position: fixed;
      top: 16px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(99, 102, 241, 0.95);
      color: #fff;
      padding: 10px 20px;
      border-radius: 24px;
      font-size: 14px;
      font-weight: 500;
      z-index: 1000;
      display: none;
      box-shadow: 0 4px 20px rgba(99, 102, 241, 0.4);
    }
    
    #mode-banner.show { display: block; }
    #mode-banner.locked { background: rgba(245, 158, 11, 0.95); }
    #mode-banner.connecting { background: rgba(34, 211, 238, 0.95); }
    
    /* Zoom indicator */
    #zoom-info {
      position: fixed;
      bottom: 90px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(20, 20, 40, 0.8);
      color: #888;
      padding: 6px 14px;
      border-radius: 16px;
      font-size: 12px;
      z-index: 999;
    }
    .tb-btn img { width: 24px; height: 24px; }
  </style>
</head>
<body>
  <div id="world">
    <svg id="edges-layer"></svg>
    <div id="nodes-layer"></div>
  </div>
  
  <div id="mode-banner"></div>
  <div id="zoom-info">100%</div>
  
  <div id="toolbar">
    <button class="tb-btn" id="btn-lock" title="${t.lock}">
      <svg viewBox="0 0 24 24"><path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z"/></svg>
    </button>
    <div class="tb-divider"></div>
    <button class="tb-btn" id="btn-add" title="${t.addNode}">
      <svg viewBox="0 0 24 24"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" fill="currentColor"/></svg>
    </button>
    <button class="tb-btn" id="btn-connect" title="${t.connection}">
      <svg viewBox="0 0 24 24"><path d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z" fill="currentColor"/></svg>
    </button>
    <button class="tb-btn" id="btn-note" title="${t.addNote}">
      <svg viewBox="0 0 24 24"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
    </button>
    <div class="tb-divider"></div>
    <button class="tb-btn" id="btn-zout" title="${t.zoomOut}">
      <svg viewBox="0 0 24 24"><path d="M19 13H5v-2h14v2z"/></svg>
    </button>
    <button class="tb-btn" id="btn-zin" title="${t.zoomIn}">
      <svg viewBox="0 0 24 24"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z"/></svg>
    </button>
    <button class="tb-btn" id="btn-center" title="${t.center}">
      <svg viewBox="0 0 24 24"><path d="M12 8c-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4-1.79-4-4-4zm8.94 3c-.46-4.17-3.77-7.48-7.94-7.94V1h-2v2.06C6.83 3.52 3.52 6.83 3.06 11H1v2h2.06c.46 4.17 3.77 7.48 7.94 7.94V23h2v-2.06c4.17-.46 7.48-3.77 7.94-7.94H23v-2h-2.06zM12 19c-3.87 0-7-3.13-7-7s3.13-7 7-7 7 3.13 7 7-3.13 7-7 7z"/></svg>
    </button>
  </div>

  <script>
    // State
    let nodes = [];
    let edges = [];
    let selectedNodeId = null;
    let scale = 0.6;
    let panX = 0;
    let panY = 0;
    
    // Interaction state
    let isLocked = false;
    let isConnecting = false;
    let connectStartId = null;
    let isDragging = false;
    let isPanning = false;
    let activePointerId = null;
    let dragNodeId = null;
    let startX = 0, startY = 0;
    let nodeStartX = 0, nodeStartY = 0;
    let panStartX = 0, panStartY = 0;
    
    // Pinch zoom
    let lastPinchDist = 0;
    let pinchCenterX = 0, pinchCenterY = 0;
    
    // Elements
    const world = document.getElementById('world');
    const edgesLayer = document.getElementById('edges-layer');
    const nodesLayer = document.getElementById('nodes-layer');
    const banner = document.getElementById('mode-banner');
    const zoomInfo = document.getElementById('zoom-info');
    
    // React Native bridge
    function send(type, data) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type, data }));
      }
    }
    
    window.handleMessage = function(msg) {
      try {
        const { type, data } = JSON.parse(msg);
        if (type === 'INIT_MINDMAP') initMap(data.nodes, data.edges);
        else if (type === 'UPDATE_NODE') updateNodeData(data.nodeId, data.updates);
        else if (type === 'ADD_NODE') { nodes.push(data.node); if(data.edge) edges.push(data.edge); render(); notifyChange(); }
        else if (type === 'ADD_EDGE') { edges.push(data.edge); render(); notifyChange(); }
        else if (type === 'DELETE_NODE') { nodes = nodes.filter(n => n.id !== data.nodeId); edges = edges.filter(e => e.source !== data.nodeId && e.target !== data.nodeId); render(); notifyChange(); }
      } catch(e) { console.error(e); }
    };
    
    function initMap(nodeData, edgeData) {
      nodes = nodeData || [];
      edges = edgeData || [];
      
      // Center on root
      const root = nodes.find(n => n.type === 'root');
      if (root) {
        panX = window.innerWidth / 2 - root.position.x * scale;
        panY = window.innerHeight / 2 - root.position.y * scale;
      }
      render();
    }
    
    function updateNodeData(nodeId, updates) {
      const idx = nodes.findIndex(n => n.id === nodeId);
      if (idx !== -1) { nodes[idx] = { ...nodes[idx], ...updates }; render(); }
    }
    
    function render() {
      renderEdges();
      renderNodes();
      updateTransform();
    }
    
    function renderNodes() {
      nodesLayer.innerHTML = '';
      nodes.forEach(node => {
        const el = document.createElement('div');
        el.className = 'node node-' + node.type + (node.id === selectedNodeId ? ' selected' : '');
        el.dataset.id = node.id;
        el.textContent = node.label;
        
        if (node.color && node.type !== 'note') {
          el.style.borderColor = node.color;
          if (node.type === 'root') {
            el.style.background = 'linear-gradient(135deg, ' + node.color + ', ' + lighten(node.color) + ')';
          }
        }
        
        if (node.notes && node.type !== 'note') {
          const badge = document.createElement('div');
          badge.className = 'node-badge';
          badge.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>';
          el.appendChild(badge);
        }
        
        // Position (offset by 3000 for the layer)
        el.style.left = (node.position.x + 3000) + 'px';
        el.style.top = (node.position.y + 3000) + 'px';
        el.style.transform = 'translate(-50%, -50%)';
        
        nodesLayer.appendChild(el);
      });
    }
    
    function renderEdges() {
      let svg = '<defs><marker id="arrow" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto"><polygon points="0 0, 10 3.5, 0 7" class="arrow-marker"/></marker></defs>';
      
      edges.forEach(edge => {
        const src = nodes.find(n => n.id === edge.source);
        const tgt = nodes.find(n => n.id === edge.target);
        if (!src || !tgt) return;
        
        const x1 = src.position.x + 3000;
        const y1 = src.position.y + 3000;
        const x2 = tgt.position.x + 3000;
        const y2 = tgt.position.y + 3000;
        
        // Curved path
        const dx = x2 - x1;
        const dy = y2 - y1;
        const cx = x1 + dx * 0.5;
        const cy = y1 + Math.min(Math.abs(dy) * 0.3, 50) * (dy >= 0 ? -1 : 1);
        
        let cls = 'edge';
        if (edge.isCustom) cls += ' edge-custom';
        else if (tgt.type === 'main') cls += ' edge-main';
        else if (tgt.type === 'sub') cls += ' edge-sub';
        else cls += ' edge-detail';
        
        const marker = edge.isCustom ? ' marker-end="url(#arrow)"' : '';
        svg += '<path class="' + cls + '" d="M' + x1 + ' ' + y1 + ' Q' + cx + ' ' + cy + ' ' + x2 + ' ' + y2 + '"' + marker + '/>';
      });
      
      edgesLayer.innerHTML = svg;
    }
    
    function updateTransform() {
      world.style.transform = 'translate(' + panX + 'px, ' + panY + 'px) scale(' + scale + ')';
      zoomInfo.textContent = Math.round(scale * 100) + '%';
    }
    
    function lighten(hex) {
      let c = hex.replace('#', '');
      if (c.length === 3) c = c[0]+c[0]+c[1]+c[1]+c[2]+c[2];
      let r = parseInt(c.substr(0,2), 16);
      let g = parseInt(c.substr(2,2), 16);
      let b = parseInt(c.substr(4,2), 16);
      r = Math.min(255, r + 30);
      g = Math.min(255, g + 30);
      b = Math.min(255, b + 30);
      return '#' + [r,g,b].map(x => x.toString(16).padStart(2,'0')).join('');
    }
    
    function notifyChange() {
      send('DATA_CHANGED', { nodes, edges });
    }
    
    function showBanner(text, cls) {
      banner.textContent = text;
      banner.className = 'show' + (cls ? ' ' + cls : '');
    }
    
    function hideBanner() {
      banner.className = '';
    }
    
    // Get node at point
    function getNodeAt(x, y) {
      const els = document.elementsFromPoint(x, y);
      for (let el of els) {
        if (el.classList.contains('node')) return el.dataset.id;
      }
      return null;
    }
    
    // Convert screen to world coords
    function screenToWorld(sx, sy) {
      return {
        x: (sx - panX) / scale - 3000,
        y: (sy - panY) / scale - 3000
      };
    }
    
    // Pointer events for unified touch/mouse
    nodesLayer.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('pointercancel', onPointerUp);
    
    function onPointerDown(e) {
      if (activePointerId !== null) return; // Already tracking
      
      const nodeId = getNodeAt(e.clientX, e.clientY);
      
      // Connecting mode
      if (isConnecting && nodeId) {
        if (!connectStartId) {
          connectStartId = nodeId;
          selectedNodeId = nodeId;
          render();
          showBanner('Hedef düğümü seçin', 'connecting');
        } else if (connectStartId !== nodeId) {
          // Create edge
          const newEdge = { id: 'e-' + Date.now(), source: connectStartId, target: nodeId, isCustom: true };
          edges.push(newEdge);
          send('EDGE_ADDED', { edge: newEdge });
          exitConnectMode();
          render();
          notifyChange();
        }
        return;
      }
      
      if (nodeId && !isLocked) {
        // Start drag
        e.preventDefault();
        activePointerId = e.pointerId;
        dragNodeId = nodeId;
        selectedNodeId = nodeId;
        isDragging = false;
        startX = e.clientX;
        startY = e.clientY;
        
        const node = nodes.find(n => n.id === nodeId);
        if (node) {
          nodeStartX = node.position.x;
          nodeStartY = node.position.y;
        }
        
        render();
        e.target.setPointerCapture(e.pointerId);
      } else if (!nodeId) {
        // Start pan
        activePointerId = e.pointerId;
        isPanning = true;
        startX = e.clientX;
        startY = e.clientY;
        panStartX = panX;
        panStartY = panY;
      }
    }
    
    function onPointerMove(e) {
      if (e.pointerId !== activePointerId) return;
      
      if (dragNodeId && !isLocked) {
        const dx = (e.clientX - startX) / scale;
        const dy = (e.clientY - startY) / scale;
        
        if (!isDragging && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) {
          isDragging = true;
        }
        
        if (isDragging) {
          const idx = nodes.findIndex(n => n.id === dragNodeId);
          if (idx !== -1) {
            nodes[idx].position = { x: nodeStartX + dx, y: nodeStartY + dy };
            
            // Update visually without full rerender for performance
            const el = document.querySelector('[data-id="' + dragNodeId + '"]');
            if (el) {
              el.classList.add('dragging');
              el.style.left = (nodes[idx].position.x + 3000) + 'px';
              el.style.top = (nodes[idx].position.y + 3000) + 'px';
            }
            renderEdges();
          }
        }
      } else if (isPanning) {
        e.preventDefault();
        panX = panStartX + (e.clientX - startX);
        panY = panStartY + (e.clientY - startY);
        updateTransform();
      }
    }
    
    function onPointerUp(e) {
      if (e.pointerId !== activePointerId) return;
      
      if (dragNodeId) {
        const el = document.querySelector('[data-id="' + dragNodeId + '"]');
        if (el) el.classList.remove('dragging');
        
        if (isDragging) {
          const node = nodes.find(n => n.id === dragNodeId);
          if (node) {
            send('NODE_MOVED', { nodeId: dragNodeId, position: node.position });
            notifyChange();
          }
        } else {
          // It was a tap, not drag - open edit modal
          const node = nodes.find(n => n.id === dragNodeId);
          if (node) send('NODE_CLICKED', { node });
        }
      }
      
      dragNodeId = null;
      isPanning = false;
      isDragging = false;
      activePointerId = null;
    }
    
    // Pinch zoom
    let touches = [];
    document.addEventListener('touchstart', e => {
      touches = Array.from(e.touches);
      if (touches.length === 2) {
        const t1 = touches[0], t2 = touches[1];
        lastPinchDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        pinchCenterX = (t1.clientX + t2.clientX) / 2;
        pinchCenterY = (t1.clientY + t2.clientY) / 2;
      }
    }, { passive: true });
    
    document.addEventListener('touchmove', e => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const t1 = e.touches[0], t2 = e.touches[1];
        const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        const delta = dist / lastPinchDist;
        
        const newScale = Math.max(0.2, Math.min(3, scale * delta));
        
        // Zoom toward center
        const cx = (t1.clientX + t2.clientX) / 2;
        const cy = (t1.clientY + t2.clientY) / 2;
        panX = cx - (cx - panX) * (newScale / scale);
        panY = cy - (cy - panY) * (newScale / scale);
        
        scale = newScale;
        lastPinchDist = dist;
        updateTransform();
      }
    }, { passive: false });
    
    // Toolbar handlers
    document.getElementById('btn-lock').addEventListener('click', () => {
      isLocked = !isLocked;
      document.getElementById('btn-lock').classList.toggle('locked', isLocked);
      if (isLocked) showBanner('Ekran Kilitli - Sadece Kaydırma', 'locked');
      else hideBanner();
    });
    
    document.getElementById('btn-add').addEventListener('click', () => {
      const pos = screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
      send('REQUEST_ADD_NODE', { position: pos });
    });
    
    document.getElementById('btn-connect').addEventListener('click', () => {
      if (isConnecting) {
        exitConnectMode();
      } else {
        isConnecting = true;
        connectStartId = null;
        document.getElementById('btn-connect').classList.add('active');
        showBanner('Başlangıç düğümünü seçin', 'connecting');
      }
    });
    
    function exitConnectMode() {
      isConnecting = false;
      connectStartId = null;
      document.getElementById('btn-connect').classList.remove('active');
      hideBanner();
    }
    
    document.getElementById('btn-note').addEventListener('click', () => {
      const pos = screenToWorld(window.innerWidth / 2, window.innerHeight / 2);
      send('REQUEST_ADD_NOTE', { position: pos });
    });
    
    document.getElementById('btn-zout').addEventListener('click', () => {
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      const newScale = Math.max(0.2, scale - 0.15);
      panX = cx - (cx - panX) * (newScale / scale);
      panY = cy - (cy - panY) * (newScale / scale);
      scale = newScale;
      updateTransform();
    });
    
    document.getElementById('btn-zin').addEventListener('click', () => {
      const cx = window.innerWidth / 2;
      const cy = window.innerHeight / 2;
      const newScale = Math.min(3, scale + 0.15);
      panX = cx - (cx - panX) * (newScale / scale);
      panY = cy - (cy - panY) * (newScale / scale);
      scale = newScale;
      updateTransform();
    });
    
    document.getElementById('btn-center').addEventListener('click', () => {
      scale = 0.6;
      const root = nodes.find(n => n.type === 'root');
      if (root) {
        panX = window.innerWidth / 2 - root.position.x * scale;
        panY = window.innerHeight / 2 - root.position.y * scale;
      }
      updateTransform();
    });
    
    // Prevent context menu
    document.addEventListener('contextmenu', e => e.preventDefault());
    
    // Ready
    send('READY', {});
  </script>
</body>
</html>
`;

interface MindMapWebViewProps {
  mindMap: MindMap;
  onNodeClick: (node: MindMapNode) => void;
  onNodeMove: (nodeId: string, position: { x: number; y: number }) => void;
  onSaveRequest: (nodes: MindMapNode[], edges: MindMapEdge[]) => void;
  onDataChange: (nodes: MindMapNode[], edges: MindMapEdge[]) => void;
  onRequestAddNode: (position: { x: number; y: number }) => void;
  onRequestAddNote: (position: { x: number; y: number }) => void;
  onEdgeAdded: (edge: MindMapEdge) => void;
  onReady?: () => void;
}

const MindMapWebView: React.FC<MindMapWebViewProps> = ({
  mindMap,
  onNodeClick,
  onNodeMove,
  onSaveRequest,
  onDataChange,
  onRequestAddNode,
  onRequestAddNote,
  onEdgeAdded,
  onReady,
}) => {
  const { t } = useTranslation();
  const webViewRef = useRef<WebView>(null);
  const htmlSource = getMindMapHTML({
    lock: t('mindmap.lock'),
    addNode: t('mindmap.addNode'),
    connection: t('mindmap.connection'),
    addNote: t('mindmap.addNote'),
    zoomOut: t('mindmap.zoomOut'),
    zoomIn: t('mindmap.zoomIn'),
    center: t('mindmap.center'),
  });
  const isInitialized = useRef(false);

  const initMindMap = useCallback(() => {
    if (webViewRef.current && mindMap) {
      const message = JSON.stringify({
        type: 'INIT_MINDMAP',
        data: { nodes: mindMap.nodes, edges: mindMap.edges },
      });
      webViewRef.current.injectJavaScript(`
        window.handleMessage('${message.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}');
        true;
      `);
    }
  }, [mindMap]);

  const handleMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const { type, data } = JSON.parse(event.nativeEvent.data);

      switch (type) {
        case 'READY':
          if (!isInitialized.current) {
            isInitialized.current = true;
            initMindMap();
            onReady?.();
          }
          break;
        case 'NODE_CLICKED':
          onNodeClick(data.node);
          break;
        case 'NODE_MOVED':
          onNodeMove(data.nodeId, data.position);
          break;
        case 'REQUEST_SAVE':
          onSaveRequest(data.nodes, data.edges);
          break;
        case 'DATA_CHANGED':
          onDataChange(data.nodes, data.edges);
          break;
        case 'REQUEST_ADD_NODE':
          onRequestAddNode(data.position);
          break;
        case 'REQUEST_ADD_NOTE':
          onRequestAddNote(data.position);
          break;
        case 'EDGE_ADDED':
          onEdgeAdded(data.edge);
          break;
      }
    } catch (error) {
      console.error('WebView message error:', error);
    }
  }, [initMindMap, onNodeClick, onNodeMove, onSaveRequest, onDataChange, onRequestAddNode, onRequestAddNote, onEdgeAdded, onReady]);

  useEffect(() => {
    if (isInitialized.current) {
      initMindMap();
    }
  }, [mindMap, initMindMap]);

  return (
    <View style={styles.container}>
      <WebView
        ref={webViewRef}
        source={{ html: htmlSource }}
        style={styles.webview}
        originWhitelist={['*']}
        onMessage={handleMessage}
        scrollEnabled={false}
        bounces={false}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        startInLoadingState={false}
        scalesPageToFit={false}
        allowsInlineMediaPlayback={true}
        cacheEnabled={true}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0C1120',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});

export default MindMapWebView;
