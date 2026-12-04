import { ToolExecutionComponent } from '@earendil-works/pi-coding-agent';
import { Container, type Component } from '@earendil-works/pi-tui';
import { header } from './layout.ts';

// Pi 1.5 gives every tool its own leading spacer. Reuse the first spacer as
// the shared heading and omit subsequent ones. Keep Pi's hit-test heights
// in sync with what was actually painted; other transcript content is untouched.
export function compactSpacing() {
  const original = Container.prototype.render, mouse = ToolExecutionComponent.prototype.handleMouse;
  const tight = new WeakSet<Component>();
  const render: typeof original = function(this: Container, width) {
    const lines = original.call(this, width);
    if (!this.children.some(c => c instanceof ToolExecutionComponent)) return lines;
    const layout = (this as unknown as {mouseLayout?: {children: {component: Component; height: number}[]}}).mouseLayout;
    if (!layout) return lines;
    const out: string[] = [];
    let offset = 0, inTable = false;
    for (const cell of layout.children) {
      const part = lines.slice(offset, offset + cell.height); offset += cell.height;
      const tool = cell.component;
      if (tool instanceof ToolExecutionComponent && (tool as unknown as {rendererState?: {declutterRow?: boolean}}).rendererState?.declutterRow && part[0] === '' && part.length > 1) {
        if (inTable) { tight.add(tool); cell.height--; }
        else { tight.delete(tool); out.push(header('  Tool','Command or file','Directory','Result','Time',width)); }
        out.push(...part.slice(1)); inTable = true;
      } else {
        tight.delete(tool); out.push(...part);
        if (part.length) inTable = false;
      }
    }
    return out;
  };
  const handleMouse: typeof mouse = function(this: ToolExecutionComponent, event) {
    return mouse.call(this, tight.has(this) ? {...event, y:event.y+1, height:event.height+1} : event);
  };
  Container.prototype.render = render; ToolExecutionComponent.prototype.handleMouse = handleMouse;
  return () => { if (Container.prototype.render === render) Container.prototype.render = original; if (ToolExecutionComponent.prototype.handleMouse === handleMouse) ToolExecutionComponent.prototype.handleMouse = mouse; };
}
