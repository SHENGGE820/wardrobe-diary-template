// Which measurements each kind of garment has. This file goes in front of the app's own
// script: a saved wardrobe is checked against it while the page is still loading.
const specFields={
  top:[['length','身長'],['chest','身寬（平放）'],['shoulder','肩寬'],['sleeve','袖長']],
  bottom:[['waist','腰圍（一圈）'],['hip','臀圍（一圈）'],['inseam','股下（內長）'],['hem','褲口寬']],
  shoes:[],
};

// Garments that are drawn to size, and where their size chart comes from.
// The sizes are borrowed from an official chart of a similar product, because the
// wardrobe's own pieces are illustrations: people can type in their label instead.
const fitTops=[['length','身長'],['chest','身寬（平放）'],['shoulder','肩寬'],['sleeve','袖長']];
const fitItems={
  0:{key:'tee',fields:fitTops,source:'https://www.caco.com.tw/product/M1HH001/09'},
  8:{key:'jacket',fields:fitTops,source:'https://www.net-fashion.net/product/770099'},
  10:{key:'shirt',fields:[...fitTops,['waist','腰寬（平放）']],source:'https://www.net-fashion.net/product/739248',optional:['waist']},
  22:{key:'pants',source:'https://www.caco.com.tw/product/H1NA046/11',optional:['inseam'],
    fields:[['waist','腰圍（一圈）'],['hip','臀圍（一圈）'],['length','褲長（全長）'],['rise','前檔（股上）'],['thigh','大腿寬（平放）'],['hem','褲口寬'],['inseam','股下（內長）']]},
  44:{key:'tee-f',fields:fitTops,source:'https://www.lativ.com.tw/product/765211610'},
  52:{key:'shirt-f',fields:fitTops,source:'https://www.net-fashion.net/product/732122'},
  65:{key:'pants-f',source:'https://www.lativ.com.tw/product/722160210',optional:['inseam'],
    fields:[['waist','腰圍（一圈）'],['hip','臀圍（一圈）'],['length','褲長（全長）'],['thigh','大腿寬（平放）'],['hem','褲口寬'],['inseam','股下（內長）']]},
  73:{key:'skirt',fields:[['waist','腰圍（一圈）'],['hip','臀圍（一圈）'],['length','裙長']],source:'https://www.lativ.com.tw/product/695290440'},
};
