<template>
  <figure class="bill-preview" aria-label="Example bill: Sally's split of dinner at Jinya, total 28 dollars and 89 cents">
    <figcaption class="bill-heading">
      <div><p class="bill-restaurant">Dinner at Jinya</p><h2>Sally's split</h2></div>
      <span class="avatar avatar-large" aria-hidden="true">S</span>
    </figcaption>
    <div class="bill-lines">
      <div class="bill-item">
        <span class="avatar" aria-hidden="true">S</span>
        <span class="item-name">Spicy Tonkotsu Ramen</span>
        <span class="item-price">$18.99</span>
      </div>
      <div class="bill-item bill-item-shared">
        <span class="avatar-stack" aria-hidden="true"><span class="avatar">S</span><span class="avatar avatar-blue">A</span></span>
        <span class="item-name">Takoyaki ($8.99) <span class="share-tag">½ share</span></span>
        <span class="item-price">$4.50</span>
      </div>
      <dl class="bill-charges"><div><dt>GST (5%)</dt><dd>$1.17</dd></div><div><dt>Tip (18%)</dt><dd>$4.23</dd></div></dl>
    </div>
    <div class="bill-total"><span>You owe</span><strong>$28.89</strong></div>
  </figure>
</template>
