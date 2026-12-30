import { assert, test } from 'orca/testing'
import { parseModel, place } from './drawio'

test('keeps nested draw.io box text and parent offset', () => {
  const shapes = parseModel(`
    <mxGraphModel>
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="lane" value="组" vertex="1" parent="1">
          <mxGeometry x="10" y="20" width="200" height="80" as="geometry"/>
        </mxCell>
        <mxCell id="box" value="&lt;b&gt;接口&lt;/b&gt;" style="fillColor=#dae8fc;strokeColor=#6c8ebf;rounded=1;" vertex="1" parent="lane">
          <mxGeometry x="30" y="15" width="80" height="40" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>`)
  const placed = place(shapes)
  const box = placed.find((shape) => shape.id === 'box')
  assert.equal(box?.text, '接口')
  assert.equal(box?.ax, 40)
  assert.equal(box?.ay, 35)
  assert.equal(box?.fill, '#dae8fc')
})
