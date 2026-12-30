export function reconcileRailOrder(saved, available) {
  return [...new Set([...(Array.isArray(saved) ? saved : []), ...available])].filter((id) => available.includes(id));
}

export function moveRailItem(order, sourceId, targetId, placement = 'before') {
  if (sourceId === targetId || !order.includes(sourceId) || !order.includes(targetId)) return order;
  const next = order.filter((id) => id !== sourceId);
  const target = next.indexOf(targetId) + (placement === 'after' ? 1 : 0);
  next.splice(target, 0, sourceId);
  return next;
}
